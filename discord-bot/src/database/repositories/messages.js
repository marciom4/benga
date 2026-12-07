'use strict';

const { get, parse, json } = require('../index');

const mapPayload = (r) => r && ({ ...r, payload: parse(r.payload, {}) });

const sent = {
  insert(d) {
    get().prepare(`INSERT INTO sent_messages (guild_id, channel_id, message_id, payload, source, author_id, created_at)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.created_at`)
      .run(d.guild_id, d.channel_id, d.message_id, json(d.payload), d.source || 'message', d.author_id || null, Date.now());
  },
  find(guildId, id) {
    return mapPayload(get().prepare('SELECT * FROM sent_messages WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  findByMessage(guildId, messageId) {
    return mapPayload(get().prepare('SELECT * FROM sent_messages WHERE guild_id = ? AND message_id = ?').get(guildId, messageId));
  },
  update(id, payload) {
    get().prepare('UPDATE sent_messages SET payload = ?, updated_at = ? WHERE id = ?').run(json(payload), Date.now(), id);
  },
  remove(guildId, id) {
    return get().prepare('DELETE FROM sent_messages WHERE guild_id = ? AND id = ?').run(guildId, id).changes;
  },
  list(guildId, { limit = 25, offset = 0 } = {}) {
    const rows = get().prepare('SELECT * FROM sent_messages WHERE guild_id = ? ORDER BY id DESC LIMIT ? OFFSET ?').all(guildId, limit, offset).map(mapPayload);
    const total = get().prepare('SELECT COUNT(*) AS c FROM sent_messages WHERE guild_id = ?').get(guildId).c;
    return { rows, total };
  },
};

const templates = {
  list(guildId) {
    return get().prepare('SELECT * FROM embed_templates WHERE guild_id = ? ORDER BY name').all(guildId).map(mapPayload);
  },
  find(guildId, id) {
    return mapPayload(get().prepare('SELECT * FROM embed_templates WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  findByName(guildId, name) {
    return mapPayload(get().prepare('SELECT * FROM embed_templates WHERE guild_id = ? AND name = ?').get(guildId, name));
  },
  save(guildId, { id, name, payload }, userId) {
    const now = Date.now();
    if (id) {
      get().prepare('UPDATE embed_templates SET name = ?, payload = ?, updated_at = ? WHERE guild_id = ? AND id = ?').run(name, json(payload), now, guildId, id);
      return this.find(guildId, id);
    }
    const info = get().prepare('INSERT INTO embed_templates (guild_id, name, payload, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?)')
      .run(guildId, name, json(payload), userId, now, now);
    return this.find(guildId, info.lastInsertRowid);
  },
  remove(guildId, id) {
    return get().prepare('DELETE FROM embed_templates WHERE guild_id = ? AND id = ?').run(guildId, id).changes;
  },
};

const mapAnnouncement = (r) => r && ({ ...r, payload: parse(r.payload, {}), channel_ids: parse(r.channel_ids, []), results: parse(r.results, []) });

const announcements = {
  create(d) {
    const info = get().prepare(`INSERT INTO announcements (guild_id, title, channel_ids, payload, mention, status, scheduled_for, author_id, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(d.guild_id, d.title, json(d.channel_ids), json(d.payload), d.mention || null, d.status, d.scheduled_for || null, d.author_id, Date.now());
    return this.find(d.guild_id, info.lastInsertRowid);
  },
  find(guildId, id) {
    return mapAnnouncement(get().prepare('SELECT * FROM announcements WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  findById(id) {
    return mapAnnouncement(get().prepare('SELECT * FROM announcements WHERE id = ?').get(id));
  },
  markResult(id, status, results) {
    get().prepare('UPDATE announcements SET status = ?, results = ?, sent_at = ? WHERE id = ?').run(status, json(results), Date.now(), id);
  },
  setStatus(id, status) {
    get().prepare('UPDATE announcements SET status = ? WHERE id = ?').run(status, id);
  },
  list(guildId, { limit = 25, offset = 0 } = {}) {
    const rows = get().prepare('SELECT * FROM announcements WHERE guild_id = ? ORDER BY id DESC LIMIT ? OFFSET ?').all(guildId, limit, offset).map(mapAnnouncement);
    const total = get().prepare('SELECT COUNT(*) AS c FROM announcements WHERE guild_id = ?').get(guildId).c;
    return { rows, total };
  },
};

const mapScheduled = (r) => r && ({ ...r, payload: parse(r.payload, {}), channel_ids: parse(r.channel_ids, []) });

const scheduled = {
  create(d) {
    const info = get().prepare(`INSERT INTO scheduled_messages (guild_id, kind, channel_ids, payload, mention, run_at, repeat_minutes,
      announcement_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(d.guild_id, d.kind || 'message', json(d.channel_ids), json(d.payload), d.mention || null, d.run_at, d.repeat_minutes || 0,
        d.announcement_id || null, d.created_by, Date.now());
    return this.find(d.guild_id, info.lastInsertRowid);
  },
  find(guildId, id) {
    return mapScheduled(get().prepare('SELECT * FROM scheduled_messages WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  due(now = Date.now()) {
    return get().prepare("SELECT * FROM scheduled_messages WHERE status = 'pending' AND run_at <= ? ORDER BY run_at LIMIT 50").all(now).map(mapScheduled);
  },
  markRun(id, { status, nextRunAt, error }) {
    get().prepare(`UPDATE scheduled_messages SET status = ?, run_at = COALESCE(?, run_at), run_count = run_count + 1,
      last_run_at = ?, last_error = ? WHERE id = ?`).run(status, nextRunAt || null, Date.now(), error || null, id);
  },
  cancel(guildId, id) {
    return get().prepare("UPDATE scheduled_messages SET status = 'cancelled' WHERE guild_id = ? AND id = ? AND status = 'pending'").run(guildId, id).changes;
  },
  list(guildId, { status, limit = 50, offset = 0 } = {}) {
    const where = status ? 'guild_id = ? AND status = ?' : 'guild_id = ?';
    const args = status ? [guildId, status] : [guildId];
    const rows = get().prepare(`SELECT * FROM scheduled_messages WHERE ${where} ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, run_at DESC LIMIT ? OFFSET ?`)
      .all(...args, limit, offset).map(mapScheduled);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM scheduled_messages WHERE ${where}`).get(...args).c;
    return { rows, total };
  },
};

module.exports = { sent, templates, announcements, scheduled };
