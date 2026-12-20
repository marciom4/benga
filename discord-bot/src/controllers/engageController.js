'use strict';

const polls = require('../systems/polls');
const events = require('../systems/events');
const duty = require('../systems/duty');
const reviews = require('../systems/reviews');
const reports = require('../systems/reports');
const engage = require('../database/repositories/engage');
const audit = require('../services/auditService');
const settings = require('../services/settingsService');
const { HttpError, pagination, paged, str } = require('../utils/httpError');
const { parseDuration } = require('../utils/time');

const DAY = 86_400_000;
const SNOW = /^\d{15,25}$/;
const host = (req) => ({ id: req.actor.id, tag: req.actor.tag });
const wrap = async (fn) => {
  try { return await fn(); } catch (err) {
    if (err.name === 'DiscordAPIError' || err instanceof HttpError) throw err;
    throw new HttpError(400, err.message);
  }
};
const log = (req, action, module, key, newValue) => audit.record({ guildId: req.guild.id, actor: req.actor, action, module, key, newValue });
const msgUrl = (g, c, m) => (m ? `https://discord.com/channels/${g}/${c}/${m}` : null);
const sinceOf = (range) => Date.now() - ({ '1d': 1, '7d': 7, '30d': 30, '90d': 90 }[range] || 7) * DAY;

// ───── Enquetes ─────
function pollList(req, res) {
  res.json({ rows: engage.polls.list(req.guild.id).map((p) => ({ ...p, ...engage.polls.results(p.id, p.options.length), url: msgUrl(p.guild_id, p.channel_id, p.message_id) })) });
}
async function pollCreate(req, res) {
  const b = req.body || {};
  if (!SNOW.test(String(b.channel_id))) throw new HttpError(400, 'Escolha o canal.');
  let duration = null;
  if (b.duration) { duration = parseDuration(String(b.duration)); if (!duration) throw new HttpError(400, 'Prazo inválido (ex.: 30m, 2h, 1d).'); }
  const p = await wrap(() => polls.create(req.guild, {
    channel_id: b.channel_id, question: str(b.question, 240), options: Array.isArray(b.options) ? b.options.slice(0, 10) : [],
    multi: !!b.multi, hide_results: !!b.hide_results, duration_ms: duration,
  }, host(req)));
  log(req, 'poll.create', 'polls', `#${p.id}`, p.question);
  res.status(201).json(p);
}
async function pollClose(req, res) { await wrap(() => polls.close(req.guild, Number(req.params.id))); log(req, 'poll.close', 'polls', `#${req.params.id}`); res.json({ ok: true }); }
async function pollRemove(req, res) { await wrap(() => polls.remove(req.guild, Number(req.params.id))); log(req, 'poll.delete', 'polls', `#${req.params.id}`); res.json({ ok: true }); }

// ───── Eventos ─────
function eventList(req, res) {
  const rows = engage.events.list(req.guild.id);
  const counts = engage.events.counts(rows.map((e) => e.id));
  res.json({ rows: rows.map((e) => ({ ...e, yes: counts[e.id]?.yes || 0, maybe: counts[e.id]?.maybe || 0, url: msgUrl(e.guild_id, e.channel_id, e.message_id) })) });
}
async function eventCreate(req, res) {
  const b = req.body || {};
  if (!SNOW.test(String(b.channel_id))) throw new HttpError(400, 'Escolha o canal.');
  const e = await wrap(() => events.create(req.guild, {
    channel_id: b.channel_id, title: str(b.title, 200), description: str(b.description, 2000), location: str(b.location, 200), image: str(b.image, 500),
    starts_at: Number(b.starts_at), slots: Number(b.slots) || 0, role_id: SNOW.test(String(b.role_id)) ? b.role_id : null,
  }, host(req)));
  log(req, 'event.create', 'events', `#${e.id}`, e.title);
  res.status(201).json(e);
}
function eventAttendees(req, res) {
  const e = engage.events.find(Number(req.params.id));
  if (!e || e.guild_id !== req.guild.id) throw new HttpError(404, 'Evento não encontrado.');
  res.json({ event: e, rows: engage.events.attendees(e.id) });
}
const eventStatus = (status) => async (req, res) => {
  await wrap(() => events.setStatus(req.guild, Number(req.params.id), status));
  log(req, `event.${status}`, 'events', `#${req.params.id}`);
  res.json({ ok: true });
};
async function eventRemove(req, res) { await wrap(() => events.remove(req.guild, Number(req.params.id))); log(req, 'event.delete', 'events', `#${req.params.id}`); res.json({ ok: true }); }

// ───── Equipes e bate-ponto ─────
async function teamsOverview(req, res) {
  const g = req.guild;
  const list = engage.teams.list(g.id);
  if (list.some((t) => t.role_id) && g.members.cache.size < g.memberCount) await g.members.fetch().catch(() => null);
  const since = sinceOf(req.query.range);
  const ranking = engage.duty.ranking(g.id, since);
  const byUser = Object.fromEntries(ranking.map((r) => [r.user_id, r]));
  const onDuty = engage.duty.onDuty(g.id);
  const onSet = new Set(onDuty.map((s) => s.user_id));
  const name = (id) => { const m = g.members.cache.get(id); return m ? (m.displayName || m.user.username) : null; };
  const teamsOut = list.map((t) => {
    const role = t.role_id ? g.roles.cache.get(t.role_id) : null;
    const members = role ? [...role.members.values()].slice(0, 300).map((m) => ({ id: m.id, name: m.displayName || m.user.username, ms: byUser[m.id]?.ms || 0, onDuty: onSet.has(m.id) })) : [];
    members.sort((a, b) => b.ms - a.ms);
    return { ...t, roleName: role?.name || null, leaderName: t.leader_id ? name(t.leader_id) : null, members, totalMs: members.reduce((a, m) => a + m.ms, 0), onDuty: members.filter((m) => m.onDuty).length };
  });
  const cfg = settings.get(g.id, 'teams');
  const channel = cfg.panelChannel ? g.channels.cache.get(cfg.panelChannel) : null;
  res.json({
    teams: teamsOut,
    onDuty: onDuty.map((s) => ({ ...s, name: name(s.user_id) || s.user_tag, team: duty.teamOf(g.members.cache.get(s.user_id), list)?.name || null })),
    ranking: ranking.slice(0, 100).map((r) => ({ ...r, name: name(r.user_id) || r.user_tag, team: duty.teamOf(g.members.cache.get(r.user_id), list)?.name || null })),
    totalMs: ranking.reduce((a, r) => a + r.ms, 0),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? msgUrl(g.id, channel.id, cfg.panelMessageId) : null,
  });
}
function dutyHistory(req, res) {
  const p = pagination(req.query);
  const userId = SNOW.test(String(req.query.user || '')) ? req.query.user : undefined;
  res.json(paged(engage.duty.history(req.guild.id, { userId, ...p }), p));
}
function teamBody(b = {}) {
  const name = str(b.name, 60);
  if (!name || name.length < 2) throw new HttpError(400, 'Dê um nome para a equipe (2 a 60 letras).');
  return { name, emoji: str(b.emoji, 64) || null, role_id: SNOW.test(String(b.role_id)) ? b.role_id : null, leader_id: SNOW.test(String(b.leader_id)) ? b.leader_id : null, description: str(b.description, 300) || null };
}
function teamCreate(req, res) {
  if (engage.teams.list(req.guild.id).length >= 50) throw new HttpError(400, 'Limite de 50 equipes.');
  const t = engage.teams.create(req.guild.id, teamBody(req.body));
  log(req, 'team.create', 'teams', t.name);
  res.status(201).json(t);
}
function teamUpdate(req, res) {
  const id = Number(req.params.id);
  if (!engage.teams.find(req.guild.id, id)) throw new HttpError(404, 'Equipe não encontrada.');
  const t = engage.teams.update(req.guild.id, id, teamBody(req.body));
  log(req, 'team.update', 'teams', t.name);
  res.json(t);
}
function teamRemove(req, res) {
  const t = engage.teams.find(req.guild.id, Number(req.params.id));
  if (!t) throw new HttpError(404, 'Equipe não encontrada.');
  engage.teams.remove(req.guild.id, t.id);
  log(req, 'team.delete', 'teams', t.name);
  res.json({ ok: true });
}
async function dutyForceOut(req, res) {
  const userId = String(req.body?.user_id || '');
  if (!SNOW.test(userId)) throw new HttpError(400, 'Membro inválido.');
  const r = await duty.stop(req.guild, userId, { by: `${req.actor.tag} (painel)` });
  if (!r.ok) throw new HttpError(400, 'Essa pessoa não está em serviço.');
  log(req, 'duty.force_out', 'teams', userId);
  res.json({ ok: true, ms: r.ms });
}
async function dutyPublish(req, res) {
  const msg = await wrap(() => duty.publishPanel(req.guild));
  log(req, 'duty.publish', 'teams');
  res.json({ ok: true, url: msg.url });
}

// ───── Avaliações ─────
function reviewList(req, res) {
  const p = pagination(req.query);
  const stars = [1, 2, 3, 4, 5].includes(Number(req.query.stars)) ? Number(req.query.stars) : undefined;
  const cfg = settings.get(req.guild.id, 'reviews');
  const channel = cfg.panelChannel ? req.guild.channels.cache.get(cfg.panelChannel) : null;
  res.json({
    ...paged(engage.reviews.list(req.guild.id, { stars, ...p }), p),
    summary: engage.reviews.summary(req.guild.id),
    month: engage.reviews.summary(req.guild.id, Date.now() - 30 * DAY),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? msgUrl(req.guild.id, channel.id, cfg.panelMessageId) : null,
  });
}
async function reviewRemove(req, res) { await wrap(() => reviews.remove(req.guild, Number(req.params.id))); log(req, 'review.delete', 'reviews', `#${req.params.id}`); res.json({ ok: true }); }
async function reviewPublish(req, res) { const msg = await wrap(() => reviews.publishPanel(req.guild)); log(req, 'review.publish', 'reviews'); res.json({ ok: true, url: msg.url }); }

// ───── Relatórios ─────
function reportView(req, res) {
  const days = Math.max(1, Math.min(365, Number(req.query.days) || 7));
  res.json(reports.collect(req.guild, Date.now() - days * DAY));
}
function reportCsv(req, res) {
  const days = Math.max(1, Math.min(365, Number(req.query.days) || 7));
  res.json({ filename: `relatorio-${days}dias.csv`, csv: reports.csv(reports.collect(req.guild, Date.now() - days * DAY)) });
}
async function reportSend(req, res) {
  const days = Math.max(1, Math.min(365, Number(req.body?.days) || 0)) || undefined;
  const msg = await wrap(() => reports.send(req.guild, { days }));
  log(req, 'report.send', 'reports');
  res.json({ ok: true, url: msg.url });
}

module.exports = {
  pollList, pollCreate, pollClose, pollRemove,
  eventList, eventCreate, eventAttendees, eventClose: eventStatus('closed'), eventOpen: eventStatus('open'), eventEnd: eventStatus('ended'), eventCancel: eventStatus('cancelled'), eventRemove,
  teamsOverview, dutyHistory, teamCreate, teamUpdate, teamRemove, dutyForceOut, dutyPublish,
  reviewList, reviewRemove, reviewPublish,
  reportView, reportCsv, reportSend,
};
