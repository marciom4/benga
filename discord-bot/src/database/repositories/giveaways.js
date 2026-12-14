'use strict';

const { get, parse, json } = require('../index');

const map = (r) => r && ({ ...r, required_roles: parse(r.required_roles, []), winner_ids: parse(r.winner_ids, []) });

module.exports = {
  create(d) {
    const info = get().prepare(`INSERT INTO giveaways (guild_id, channel_id, prize, description, winners, ends_at, host_id, host_tag, required_roles, min_level, min_days, created_at)
      VALUES (@guild_id, @channel_id, @prize, @description, @winners, @ends_at, @host_id, @host_tag, @required_roles, @min_level, @min_days, @now)`)
      .run({ ...d, description: d.description || null, required_roles: json(d.required_roles || []), min_level: d.min_level || 0, min_days: d.min_days || 0, now: Date.now() });
    return this.find(info.lastInsertRowid);
  },
  find(id) {
    return map(get().prepare('SELECT * FROM giveaways WHERE id = ?').get(id));
  },
  setMessage(id, messageId) {
    get().prepare('UPDATE giveaways SET message_id = ? WHERE id = ?').run(messageId, id);
  },
  list(guildId, { status, limit = 50 } = {}) {
    const rows = status
      ? get().prepare('SELECT * FROM giveaways WHERE guild_id = ? AND status = ? ORDER BY id DESC LIMIT ?').all(guildId, status, limit)
      : get().prepare('SELECT * FROM giveaways WHERE guild_id = ? ORDER BY id DESC LIMIT ?').all(guildId, limit);
    return rows.map(map);
  },
  due(now = Date.now()) {
    return get().prepare("SELECT * FROM giveaways WHERE status = 'running' AND ends_at <= ? ORDER BY ends_at LIMIT 20").all(now).map(map);
  },
  finish(id, status, winners) {
    get().prepare('UPDATE giveaways SET status = ?, winner_ids = ?, ended_at = ? WHERE id = ?').run(status, json(winners), Date.now(), id);
  },
  setWinners(id, winners) {
    get().prepare('UPDATE giveaways SET winner_ids = ? WHERE id = ?').run(json(winners), id);
  },
  toggleEntry(id, userId) {
    const has = get().prepare('SELECT 1 FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').get(id, userId);
    if (has) get().prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').run(id, userId);
    else get().prepare('INSERT INTO giveaway_entries (giveaway_id, user_id, created_at) VALUES (?, ?, ?)').run(id, userId, Date.now());
    return !has;
  },
  entries(id) {
    return get().prepare('SELECT user_id FROM giveaway_entries WHERE giveaway_id = ?').all(id).map((r) => r.user_id);
  },
  count(id) {
    return get().prepare('SELECT COUNT(*) AS c FROM giveaway_entries WHERE giveaway_id = ?').get(id).c;
  },
  counts(ids) {
    if (!ids.length) return {};
    const rows = get().prepare(`SELECT giveaway_id, COUNT(*) AS c FROM giveaway_entries WHERE giveaway_id IN (${ids.map(() => '?').join(',')}) GROUP BY giveaway_id`).all(...ids);
    return Object.fromEntries(rows.map((r) => [r.giveaway_id, r.c]));
  },
};
