'use strict';

const repo = require('../database/repositories/suggestions');
const suggestions = require('../systems/suggestions');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate, pagination, paged, str } = require('../utils/httpError');
const { id } = require('./ticketsController');

function list(req, res) {
  const p = pagination(req.query);
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : undefined;
  const result = repo.list(req.guild.id, { status, search: str(req.query.search), ...p });
  // Never reveal the author of anonymous suggestions in the panel list.
  result.rows = result.rows.map((s) => (s.anonymous ? { ...s, user_id: null, user_tag: null } : s));
  res.json({ ...paged(result, p), counts: repo.counts(req.guild.id) });
}

async function decide(req, res) {
  const data = validate(schemas.decision, req.body);
  try {
    const s = await suggestions.decide(req.guild, id(req.params.suggestionId), data.status, { id: req.actor.id, tag: `${req.actor.tag} (painel)` }, data.reason || null);
    audit.record({ guildId: req.guild.id, actor: req.actor, action: `suggestion.${data.status}`, module: 'suggestions', key: `#${s.number}`, newValue: data.reason || null });
    res.json(s);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
}

async function publish(req, res) {
  let msg;
  try {
    msg = await suggestions.publishPanel(req.guild);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'suggestions.publish', module: 'suggestions' });
  res.json({ ok: true, url: msg.url });
}

module.exports = { list, decide, publish };
