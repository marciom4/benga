'use strict';

const { entries, channels } = require('../database/repositories/farm');
const farm = require('../systems/farm');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { HttpError, pagination, paged, str } = require('../utils/httpError');

const STATUSES = ['pending', 'approved', 'rejected'];

function status(req, res) {
  const cfg = settings.get(req.guild.id, 'farm');
  const channel = cfg.panelChannel ? req.guild.channels.cache.get(cfg.panelChannel) : null;
  const p = farm.period(req.guild.id, 0, cfg);
  res.json({
    problems: farm.problems(req.guild, cfg),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? `https://discord.com/channels/${req.guild.id}/${channel.id}/${cfg.panelMessageId}` : null,
    period: p,
    counts: entries.counts(req.guild.id, p.start),
    channels: channels.count(req.guild.id),
  });
}

function list(req, res) {
  const p = pagination(req.query);
  const st = STATUSES.includes(req.query.status) ? req.query.status : undefined;
  res.json(paged(entries.list(req.guild.id, { status: st, search: str(req.query.search), ...p }), p));
}

function ranking(req, res) {
  const offset = Math.min(52, Math.max(0, parseInt(req.query.offset, 10) || 0));
  res.json(farm.ranking(req.guild.id, offset));
}

async function decide(req, res) {
  const id = Number(req.params.entryId);
  const st = req.body?.status;
  if (!Number.isInteger(id) || !['approved', 'rejected'].includes(st)) throw new HttpError(400, 'Pedido inválido.');
  let saved;
  try {
    saved = await farm.decide(req.guild, id, st, { id: req.actor.id, tag: `${req.actor.tag} (painel)` });
  } catch (err) {
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `farm.${st}`, module: 'farm', key: `#${id}` });
  res.json(saved);
}

async function publish(req, res) {
  let msg;
  try {
    msg = await farm.publishPanel(req.guild);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'farm.publish', module: 'farm' });
  res.json({ ok: true, url: msg.url });
}

module.exports = { status, list, ranking, decide, publish };
