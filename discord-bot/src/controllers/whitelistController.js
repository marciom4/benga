'use strict';

const { responses } = require('../database/repositories/whitelist');
const whitelist = require('../systems/whitelist');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate, pagination, paged, str } = require('../utils/httpError');

const STATUSES = ['pending', 'approved', 'rejected'];

function status(req, res) {
  const cfg = settings.get(req.guild.id, 'whitelist');
  const channel = cfg.panelChannel ? req.guild.channels.cache.get(cfg.panelChannel) : null;
  res.json({
    problems: whitelist.problems(req.guild, cfg),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? `https://discord.com/channels/${req.guild.id}/${channel.id}/${cfg.panelMessageId}` : null,
    counts: responses.counts(req.guild.id),
  });
}

function list(req, res) {
  const p = pagination(req.query);
  const st = STATUSES.includes(req.query.status) ? req.query.status : undefined;
  res.json({ ...paged(responses.list(req.guild.id, { status: st, search: str(req.query.search), ...p }), p), counts: responses.counts(req.guild.id) });
}

async function decide(req, res) {
  const id = Number(req.params.responseId);
  const response = Number.isInteger(id) ? responses.find(id) : null;
  if (!response || response.guild_id !== req.guild.id) throw new HttpError(404, 'Whitelist não encontrada.');
  if (response.status !== 'pending') throw new HttpError(400, 'Esta whitelist já foi avaliada.');
  const data = validate(schemas.decision, req.body);
  const result = await whitelist.finalize(req.guild, id, data.status, { id: req.actor.id, tag: `${req.actor.tag} (painel)` }, data.reason || null);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `whitelist.${data.status}`, module: 'whitelist', key: `#${id}`, newValue: data.reason || null });
  res.json(result);
}

async function publish(req, res) {
  let msg;
  try {
    msg = await whitelist.publishPanel(req.guild);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'whitelist.publish', module: 'whitelist' });
  res.json({ ok: true, url: msg.url });
}

module.exports = { status, list, decide, publish };
