'use strict';

const { get, parse, json } = require('../index');

const map = (r) => r && ({
  ...r,
  channel_ids: parse(r.channel_ids, []),
  payload: parse(r.payload, {}),
  schedule: parse(r.schedule, {}),
  last_messages: parse(r.last_messages, {}),
  delete_previous: !!r.delete_previous,
  enabled: !!r.enabled,
});

const autoMessages = {
  list(guildId) {
    return get().prepare('SELECT * FROM auto_messages WHERE guild_id = ? ORDER BY id').all(guildId).map(map);
  },
  find(guildId, id) {
    return map(get().prepare('SELECT * FROM auto_messages WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  count(guildId) {
    return get().prepare('SELECT COUNT(*) AS c FROM auto_messages WHERE guild_id = ?').get(guildId).c;
  },
  save(guildId, d, nextRunAt, userId) {
    const now = Date.now();
    const values = [d.name, json(d.channel_ids), json(d.payload), d.mention || null, json(d.schedule), d.delete_previous ? 1 : 0, d.enabled ? 1 : 0, nextRunAt];
    if (d.id) {
      get().prepare(`UPDATE auto_messages SET name=?, channel_ids=?, payload=?, mention=?, schedule=?, delete_previous=?, enabled=?, next_run_at=?, updated_at=?
        WHERE guild_id=? AND id=?`).run(...values, now, guildId, d.id);
      return this.find(guildId, d.id);
    }
    const info = get().prepare(`INSERT INTO auto_messages (name, channel_ids, payload, mention, schedule, delete_previous, enabled, next_run_at, created_by, created_at, updated_at, guild_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(...values, userId || null, now, now, guildId);
    return this.find(guildId, info.lastInsertRowid);
  },
  setEnabled(guildId, id, enabled, nextRunAt) {
    get().prepare('UPDATE auto_messages SET enabled = ?, next_run_at = ?, updated_at = ? WHERE guild_id = ? AND id = ?').run(enabled ? 1 : 0, nextRunAt, Date.now(), guildId, id);
    return this.find(guildId, id);
  },
  remove(guildId, id) {
    return get().prepare('DELETE FROM auto_messages WHERE guild_id = ? AND id = ?').run(guildId, id).changes;
  },
  due(now = Date.now()) {
    return get().prepare('SELECT * FROM auto_messages WHERE enabled = 1 AND next_run_at IS NOT NULL AND next_run_at <= ? ORDER BY next_run_at LIMIT 50').all(now).map(map);
  },
  /** Moves the next run forward before sending, so a crash never sends twice. */
  claim(id, expectedNext, nextRunAt) {
    return get().prepare('UPDATE auto_messages SET next_run_at = ? WHERE id = ? AND next_run_at = ?').run(nextRunAt, id, expectedNext).changes;
  },
  markRun(id, { error, lastMessages }) {
    get().prepare('UPDATE auto_messages SET last_run_at = ?, last_error = ?, last_messages = ?, run_count = run_count + 1 WHERE id = ?')
      .run(Date.now(), error || null, json(lastMessages || {}), id);
  },
};

module.exports = { autoMessages };
