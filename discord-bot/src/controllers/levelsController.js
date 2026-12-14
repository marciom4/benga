'use strict';

const levels = require('../systems/levels');
const { levels: repo } = require('../database/repositories/levels');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { HttpError } = require('../utils/httpError');

const page = (q) => ({ limit: Math.min(100, Math.max(1, Number(q.limit) || 25)), offset: Math.max(0, Number(q.offset) || 0) });

function describe(guild, r) {
  const m = guild.members.cache.get(r.user_id);
  const info = levels.levelInfo(r.xp);
  return {
    user_id: r.user_id, name: m?.displayName || null, username: m?.user.username || null, avatar: m?.user.displayAvatarURL({ size: 64 }) || null,
    xp: r.xp, level: info.level, current: info.current, needed: info.needed, messages: r.messages, voice_minutes: r.voice_minutes,
  };
}

async function leaderboard(req, res) {
  const by = ['xp', 'messages', 'voice'].includes(req.query.by) ? req.query.by : 'xp';
  const p = page(req.query);
  const { rows, total } = repo.top(req.guild.id, { by, ...p });
  const missing = rows.filter((r) => !req.guild.members.cache.has(r.user_id)).map((r) => r.user_id);
  if (missing.length) await req.guild.members.fetch({ user: missing }).catch(() => null);
  res.json({ total, offset: p.offset, rows: rows.map((r, i) => ({ position: p.offset + i + 1, ...describe(req.guild, r) })) });
}

async function adjust(req, res) {
  const { user_id: userId, mode } = req.body || {};
  const amount = Number(req.body?.amount);
  if (!/^\d{15,25}$/.test(String(userId))) throw new HttpError(400, 'Membro inválido.');
  if (!['add', 'remove', 'level', 'reset'].includes(mode)) throw new HttpError(400, 'Ação inválida.');
  const member = await req.guild.members.fetch(userId).catch(() => null);
  if (!member) throw new HttpError(404, 'Membro não está no servidor.');
  if (mode === 'reset') repo.reset(req.guild.id, userId);
  else {
    if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000) throw new HttpError(400, 'Quantidade inválida.');
    if (mode === 'level') await levels.adjust(member, 'set', levels.totalXpFor(Math.min(500, amount)));
    else await levels.adjust(member, mode, amount);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `levels.${mode}`, module: 'levels', key: userId, newValue: mode === 'reset' ? null : amount });
  res.json(levels.profile(req.guild.id, userId));
}

function resetAll(req, res) {
  if (req.body?.confirm !== req.guild.name) throw new HttpError(400, 'Digite o nome do servidor para confirmar.');
  const n = repo.reset(req.guild.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'levels.resetAll', module: 'levels', newValue: n });
  res.json({ ok: true, removed: n });
}

/** Ranking público (só se o servidor ligar a opção). */
async function publicLeaderboard(req, res) {
  const guild = require('../bot/registry').findGuild(req.params.guildId);
  if (!guild || !settings.isEnabled(guild.id, 'levels') || !settings.get(guild.id, 'levels').publicLeaderboard) throw new HttpError(404, 'Ranking não encontrado ou não é público.');
  const { rows } = repo.top(guild.id, { by: 'xp', limit: 100 });
  const missing = rows.filter((r) => !guild.members.cache.has(r.user_id)).map((r) => r.user_id);
  if (missing.length) await guild.members.fetch({ user: missing }).catch(() => null);
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    guild: { name: guild.name, icon: guild.iconURL({ size: 128 }), memberCount: guild.memberCount },
    rows: rows.map((r, i) => { const d = describe(guild, r); return { position: i + 1, name: d.name || 'Membro que saiu', avatar: d.avatar, level: d.level, xp: d.xp, current: d.current, needed: d.needed, messages: d.messages }; }),
  });
}

module.exports = { leaderboard, adjust, resetAll, publicLeaderboard };
