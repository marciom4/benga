'use strict';

const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const { voiceTime } = require('../database/repositories/levels');
const { inviteJoins } = require('../database/repositories/voiceInvites');
const { dayKey } = require('../utils/time');

const daysOf = (q) => ([7, 30, 90].includes(Number(q.days)) ? Number(q.days) : 30);
const tzOf = (guildId) => settings.get(guildId, 'general').timezone;

function member(guild, id, fallback = null) {
  const m = guild.members.cache.get(id);
  return { user_id: id, name: m?.displayName || fallback, username: m?.user.username || null, avatar: m?.user.displayAvatarURL({ size: 64 }) || null, inServer: !!m };
}

function summary(req, res) {
  const days = daysOf(req.query);
  const series = stats.series(req.guild.id, days, tzOf(req.guild.id));
  const sum = (f) => series.reduce((a, d) => a + (d[f] || 0), 0);
  const since = Date.now() - days * 86_400_000;
  res.json({
    days, series,
    totals: { messages: sum('messages'), joins: sum('joins'), leaves: sum('leaves'), voice_minutes: sum('voice_minutes'), commands: sum('commands') },
    sources: inviteJoins.sources(req.guild.id, since),
    memberCount: req.guild.memberCount,
  });
}

async function voice(req, res) {
  const days = daysOf(req.query);
  const g = req.guild;
  const fromDay = dayKey(Date.now() - (days - 1) * 86_400_000, tzOf(g.id));
  const roleId = /^\d{15,25}$/.test(req.query.role || '') ? req.query.role : null;
  let rows;
  if (roleId) {
    const role = g.roles.cache.get(roleId);
    if (role && g.members.cache.size < g.memberCount) await g.members.fetch().catch(() => null);
    const ids = role ? [...role.members.keys()].slice(0, 500) : [];
    const found = Object.fromEntries(voiceTime.top(g.id, fromDay, { limit: 500, userIds: ids }).map((r) => [r.user_id, r.minutes]));
    // Relatório da equipe: mostra também quem ficou com 0 minutos.
    rows = ids.map((id) => ({ user_id: id, minutes: found[id] || 0 })).sort((a, b) => b.minutes - a.minutes);
  } else {
    rows = voiceTime.top(g.id, fromDay, { limit: 50 });
    const missing = rows.filter((r) => !g.members.cache.has(r.user_id)).map((r) => r.user_id);
    if (missing.length) await g.members.fetch({ user: missing }).catch(() => null);
  }
  res.json({ days, role: roleId, rows: rows.map((r) => ({ ...member(g, r.user_id), minutes: r.minutes })) });
}

async function invites(req, res) {
  const days = Number(req.query.days) === 0 ? 0 : daysOf(req.query);
  const g = req.guild;
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const { rows, total } = inviteJoins.top(g.id, { since, limit: 50 });
  const recent = inviteJoins.recent(g.id, 30);
  const missing = [...new Set([...rows.map((r) => r.inviter_id), ...recent.map((r) => r.user_id)])].filter((id) => id && !g.members.cache.has(id));
  if (missing.length) await g.members.fetch({ user: missing.slice(0, 100) }).catch(() => null);
  res.json({
    days, total, enabled: settings.isEnabled(g.id, 'invites'),
    canTrack: g.members.me.permissions.has('ManageGuild'),
    rows: rows.map((r) => ({ ...member(g, r.inviter_id, r.inviter_tag), total: r.total, valid: r.valid, left: r.left_count, fake: r.fake })),
    recent: recent.map((r) => ({ id: r.id, user: member(g, r.user_id, r.user_tag), inviter: r.inviter_id ? member(g, r.inviter_id, r.inviter_tag) : null, code: r.code, fake: !!r.fake, joined_at: r.joined_at, left_at: r.left_at })),
  });
}

module.exports = { summary, voice, invites };
