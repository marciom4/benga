'use strict';

const { get, parse, json } = require('../index');

/** Enquetes, eventos, equipes, bate-ponto e avaliações. */

const pollMap = (r) => r && ({ ...r, options: parse(r.options, []), multi: !!r.multi, hide_results: !!r.hide_results });

const polls = {
  create(d) {
    const info = get().prepare(`INSERT INTO polls (guild_id, channel_id, question, options, multi, hide_results, ends_at, host_id, host_tag, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(d.guild_id, d.channel_id, d.question, json(d.options), d.multi ? 1 : 0, d.hide_results ? 1 : 0, d.ends_at || null, d.host_id || null, d.host_tag || null, Date.now());
    return this.find(info.lastInsertRowid);
  },
  find(id) { return pollMap(get().prepare('SELECT * FROM polls WHERE id = ?').get(id)); },
  setMessage(id, messageId) { get().prepare('UPDATE polls SET message_id = ? WHERE id = ?').run(messageId, id); },
  list(guildId, limit = 100) { return get().prepare('SELECT * FROM polls WHERE guild_id = ? ORDER BY id DESC LIMIT ?').all(guildId, limit).map(pollMap); },
  due(now = Date.now()) { return get().prepare("SELECT * FROM polls WHERE status = 'open' AND ends_at IS NOT NULL AND ends_at <= ? LIMIT 20").all(now).map(pollMap); },
  close(id, status = 'closed') { get().prepare('UPDATE polls SET status = ?, ended_at = ? WHERE id = ?').run(status, Date.now(), id); },
  remove(id) {
    get().prepare('DELETE FROM poll_votes WHERE poll_id = ?').run(id);
    get().prepare('DELETE FROM polls WHERE id = ?').run(id);
  },
  /** Vota: em enquete de uma escolha troca o voto (clicar de novo na mesma opção tira o voto). Devolve 'added' | 'removed' | 'changed'. */
  vote(pollId, userId, option, multi) {
    const db = get();
    return db.transaction(() => {
      const has = db.prepare('SELECT 1 FROM poll_votes WHERE poll_id = ? AND user_id = ? AND option = ?').get(pollId, userId, option);
      if (has) { db.prepare('DELETE FROM poll_votes WHERE poll_id = ? AND user_id = ? AND option = ?').run(pollId, userId, option); return 'removed'; }
      let changed = false;
      if (!multi) changed = db.prepare('DELETE FROM poll_votes WHERE poll_id = ? AND user_id = ?').run(pollId, userId).changes > 0;
      db.prepare('INSERT INTO poll_votes (poll_id, user_id, option, created_at) VALUES (?, ?, ?, ?)').run(pollId, userId, option, Date.now());
      return changed ? 'changed' : 'added';
    })();
  },
  results(pollId, size) {
    const counts = Array(size).fill(0);
    for (const r of get().prepare('SELECT option, COUNT(*) AS c FROM poll_votes WHERE poll_id = ? GROUP BY option').all(pollId)) if (r.option < size) counts[r.option] = r.c;
    const voters = get().prepare('SELECT COUNT(DISTINCT user_id) AS c FROM poll_votes WHERE poll_id = ?').get(pollId).c;
    return { counts, voters };
  },
  votesOf(pollId, userId) { return get().prepare('SELECT option FROM poll_votes WHERE poll_id = ? AND user_id = ?').all(pollId, userId).map((r) => r.option); },
  countSince(guildId, since) { return get().prepare('SELECT COUNT(*) AS c FROM polls WHERE guild_id = ? AND created_at >= ?').get(guildId, since).c; },
};

const events = {
  create(d) {
    const info = get().prepare(`INSERT INTO events (guild_id, channel_id, title, description, location, image, starts_at, slots, role_id, host_id, host_tag, created_at)
      VALUES (@guild_id, @channel_id, @title, @description, @location, @image, @starts_at, @slots, @role_id, @host_id, @host_tag, @now)`)
      .run({ description: null, location: null, image: null, role_id: null, host_id: null, host_tag: null, slots: 0, ...d, now: Date.now() });
    return this.find(info.lastInsertRowid);
  },
  find(id) { return get().prepare('SELECT * FROM events WHERE id = ?').get(id); },
  setMessage(id, messageId) { get().prepare('UPDATE events SET message_id = ? WHERE id = ?').run(messageId, id); },
  list(guildId, limit = 100) { return get().prepare('SELECT * FROM events WHERE guild_id = ? ORDER BY starts_at DESC LIMIT ?').all(guildId, limit); },
  setStatus(id, status) { get().prepare('UPDATE events SET status = ?, ended_at = ? WHERE id = ?').run(status, status === 'open' ? null : Date.now(), id); },
  markReminded(id) { get().prepare('UPDATE events SET reminded = 1 WHERE id = ?').run(id); },
  toRemind(now, ms) { return get().prepare("SELECT * FROM events WHERE status IN ('open', 'closed') AND reminded = 0 AND starts_at - ? <= ? AND starts_at > ? LIMIT 20").all(ms, now, now); },
  toEnd(now) { return get().prepare("SELECT * FROM events WHERE status IN ('open', 'closed') AND starts_at <= ? LIMIT 20").all(now); },
  rsvp(eventId, userId, userTag, status) {
    if (!status) return get().prepare('DELETE FROM event_rsvps WHERE event_id = ? AND user_id = ?').run(eventId, userId).changes > 0;
    get().prepare(`INSERT INTO event_rsvps (event_id, user_id, user_tag, status, created_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(event_id, user_id) DO UPDATE SET status = excluded.status, user_tag = excluded.user_tag`).run(eventId, userId, userTag, status, Date.now());
    return true;
  },
  rsvpOf(eventId, userId) { return get().prepare('SELECT status FROM event_rsvps WHERE event_id = ? AND user_id = ?').get(eventId, userId)?.status || null; },
  attendees(eventId) { return get().prepare('SELECT user_id, user_tag, status, created_at FROM event_rsvps WHERE event_id = ? ORDER BY created_at').all(eventId); },
  counts(ids) {
    if (!ids.length) return {};
    const rows = get().prepare(`SELECT event_id, status, COUNT(*) AS c FROM event_rsvps WHERE event_id IN (${ids.map(() => '?').join(',')}) GROUP BY event_id, status`).all(...ids);
    const out = {};
    for (const r of rows) (out[r.event_id] ||= { yes: 0, maybe: 0 })[r.status] = r.c;
    return out;
  },
  remove(id) {
    get().prepare('DELETE FROM event_rsvps WHERE event_id = ?').run(id);
    get().prepare('DELETE FROM events WHERE id = ?').run(id);
  },
  countSince(guildId, since) { return get().prepare('SELECT COUNT(*) AS c FROM events WHERE guild_id = ? AND created_at >= ?').get(guildId, since).c; },
};

const teams = {
  list(guildId) { return get().prepare('SELECT * FROM teams WHERE guild_id = ? ORDER BY name COLLATE NOCASE').all(guildId); },
  find(guildId, id) { return get().prepare('SELECT * FROM teams WHERE guild_id = ? AND id = ?').get(guildId, id); },
  create(guildId, d) {
    const info = get().prepare('INSERT INTO teams (guild_id, name, emoji, role_id, leader_id, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(guildId, d.name, d.emoji || null, d.role_id || null, d.leader_id || null, d.description || null, Date.now());
    return this.find(guildId, info.lastInsertRowid);
  },
  update(guildId, id, d) {
    get().prepare('UPDATE teams SET name = ?, emoji = ?, role_id = ?, leader_id = ?, description = ? WHERE guild_id = ? AND id = ?')
      .run(d.name, d.emoji || null, d.role_id || null, d.leader_id || null, d.description || null, guildId, id);
    return this.find(guildId, id);
  },
  remove(guildId, id) { return get().prepare('DELETE FROM teams WHERE guild_id = ? AND id = ?').run(guildId, id).changes > 0; },
};

const duty = {
  open(guildId, userId) { return get().prepare('SELECT * FROM duty_sessions WHERE guild_id = ? AND user_id = ? AND ended_at IS NULL').get(guildId, userId); },
  start(guildId, userId, userTag) {
    const info = get().prepare('INSERT INTO duty_sessions (guild_id, user_id, user_tag, started_at) VALUES (?, ?, ?, ?)').run(guildId, userId, userTag, Date.now());
    return get().prepare('SELECT * FROM duty_sessions WHERE id = ?').get(info.lastInsertRowid);
  },
  stop(id, endedBy = null, at = Date.now()) {
    get().prepare('UPDATE duty_sessions SET ended_at = ?, ended_by = ? WHERE id = ? AND ended_at IS NULL').run(at, endedBy, id);
    return get().prepare('SELECT * FROM duty_sessions WHERE id = ?').get(id);
  },
  onDuty(guildId) { return get().prepare('SELECT * FROM duty_sessions WHERE guild_id = ? AND ended_at IS NULL ORDER BY started_at').all(guildId); },
  stale(cutoff) { return get().prepare('SELECT * FROM duty_sessions WHERE ended_at IS NULL AND started_at <= ? LIMIT 100').all(cutoff); },
  /** Tempo em serviço por pessoa desde `since` (sessões abertas contam até agora). */
  ranking(guildId, since = 0) {
    const now = Date.now();
    return get().prepare(`SELECT user_id, MAX(user_tag) AS user_tag, COUNT(*) AS sessions,
      SUM(MIN(COALESCE(ended_at, ?), ?) - MAX(started_at, ?)) AS ms
      FROM duty_sessions WHERE guild_id = ? AND COALESCE(ended_at, ?) > ? GROUP BY user_id ORDER BY ms DESC LIMIT 200`).all(now, now, since, guildId, now, since);
  },
  history(guildId, { userId, limit = 50, offset = 0 } = {}) {
    const where = userId ? 'guild_id = ? AND user_id = ?' : 'guild_id = ?';
    const args = userId ? [guildId, userId] : [guildId];
    return {
      rows: get().prepare(`SELECT * FROM duty_sessions WHERE ${where} ORDER BY started_at DESC LIMIT ? OFFSET ?`).all(...args, limit, offset),
      total: get().prepare(`SELECT COUNT(*) AS c FROM duty_sessions WHERE ${where}`).get(...args).c,
    };
  },
  totalMs(guildId, since) {
    const now = Date.now();
    return get().prepare('SELECT COALESCE(SUM(MIN(COALESCE(ended_at, ?), ?) - MAX(started_at, ?)), 0) AS ms FROM duty_sessions WHERE guild_id = ? AND COALESCE(ended_at, ?) > ?')
      .get(now, now, since, guildId, now, since).ms;
  },
};

const reviews = {
  create(d) {
    const info = get().prepare('INSERT INTO reviews (guild_id, user_id, user_tag, stars, comment, about, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(d.guild_id, d.user_id, d.user_tag, d.stars, d.comment || null, d.about || null, Date.now());
    return get().prepare('SELECT * FROM reviews WHERE id = ?').get(info.lastInsertRowid);
  },
  setMessage(id, channelId, messageId) { get().prepare('UPDATE reviews SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id); },
  find(guildId, id) { return get().prepare('SELECT * FROM reviews WHERE guild_id = ? AND id = ?').get(guildId, id); },
  lastOf(guildId, userId) { return get().prepare('SELECT * FROM reviews WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1').get(guildId, userId); },
  list(guildId, { stars, limit = 25, offset = 0 } = {}) {
    const where = stars ? 'guild_id = ? AND stars = ?' : 'guild_id = ?';
    const args = stars ? [guildId, stars] : [guildId];
    return {
      rows: get().prepare(`SELECT * FROM reviews WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...args, limit, offset),
      total: get().prepare(`SELECT COUNT(*) AS c FROM reviews WHERE ${where}`).get(...args).c,
    };
  },
  summary(guildId, since = 0) {
    const r = get().prepare('SELECT COUNT(*) AS total, AVG(stars) AS avg FROM reviews WHERE guild_id = ? AND created_at >= ?').get(guildId, since);
    const dist = [0, 0, 0, 0, 0];
    for (const d of get().prepare('SELECT stars, COUNT(*) AS c FROM reviews WHERE guild_id = ? AND created_at >= ? GROUP BY stars').all(guildId, since)) if (d.stars >= 1 && d.stars <= 5) dist[d.stars - 1] = d.c;
    return { total: r.total, avg: r.avg ? Math.round(r.avg * 10) / 10 : null, dist };
  },
  remove(guildId, id) { return get().prepare('DELETE FROM reviews WHERE guild_id = ? AND id = ?').run(guildId, id).changes > 0; },
};

module.exports = { polls, events, teams, duty, reviews };
