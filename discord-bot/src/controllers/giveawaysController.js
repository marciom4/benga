'use strict';

const giveaways = require('../systems/giveaways');
const repo = require('../database/repositories/giveaways');
const audit = require('../services/auditService');
const { HttpError } = require('../utils/httpError');
const { parseDuration } = require('../utils/time');

const wrap = async (fn) => {
  try { return await fn(); } catch (err) {
    if (err.name === 'DiscordAPIError' || err instanceof HttpError) throw err;
    throw new HttpError(400, err.message);
  }
};

function list(req, res) {
  const rows = repo.list(req.guild.id, { limit: 100 });
  const counts = repo.counts(rows.map((r) => r.id));
  res.json({ rows: rows.map((r) => ({ ...r, entries: counts[r.id] || 0, url: r.message_id ? `https://discord.com/channels/${r.guild_id}/${r.channel_id}/${r.message_id}` : null })) });
}

async function create(req, res) {
  const b = req.body || {};
  const prize = String(b.prize || '').trim();
  if (!prize || prize.length > 200) throw new HttpError(400, 'Escreva o prêmio (até 200 caracteres).');
  if (!/^\d{15,25}$/.test(String(b.channel_id))) throw new HttpError(400, 'Escolha o canal.');
  const duration = typeof b.duration === 'number' ? b.duration * 60_000 : parseDuration(b.duration);
  if (!duration) throw new HttpError(400, 'Duração inválida (ex.: 30m, 2h, 1d).');
  const winners = Number(b.winners) || 1;
  if (!Number.isInteger(winners) || winners < 1 || winners > 50) throw new HttpError(400, 'Ganhadores: de 1 a 50.');
  const roles = Array.isArray(b.required_roles) ? b.required_roles.filter((r) => /^\d{15,25}$/.test(r)).slice(0, 10) : [];
  const g = await wrap(() => giveaways.create(req.guild, {
    channel_id: b.channel_id, prize, description: String(b.description || '').slice(0, 1000) || null, winners, duration_ms: duration,
    required_roles: roles, min_level: Math.max(0, Math.min(500, Number(b.min_level) || 0)), min_days: Math.max(0, Math.min(3650, Number(b.min_days) || 0)),
  }, { id: req.actor.id, tag: req.actor.tag }));
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'giveaway.create', module: 'giveaways', key: `#${g.id}`, newValue: prize });
  res.status(201).json(g);
}

const action = (name, fn) => async (req, res) => {
  const id = Number(req.params.giveawayId);
  const result = await wrap(() => fn(req, id));
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `giveaway.${name}`, module: 'giveaways', key: `#${id}` });
  res.json({ ok: true, result });
};

module.exports = {
  list,
  create,
  end: action('end', (req, id) => giveaways.end(req.guild, id)),
  reroll: action('reroll', (req, id) => giveaways.reroll(req.guild, id, Math.max(1, Math.min(10, Number(req.body?.count) || 1)))),
  cancel: action('cancel', (req, id) => giveaways.cancel(req.guild, id)),
};
