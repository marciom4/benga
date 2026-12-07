'use strict';

const { get, parse, json } = require('../index');

const eventLogs = {
  insert(d) {
    const info = get().prepare(`INSERT INTO event_logs (guild_id, type, actor_id, target_id, summary, data, created_at)
      VALUES (?,?,?,?,?,?,?)`).run(d.guild_id, d.type, d.actor_id || null, d.target_id || null, d.summary || null, json(d.data || {}), Date.now());
    return { id: info.lastInsertRowid, ...d, created_at: Date.now() };
  },
  list(guildId, { type, search, limit = 50, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (type) where.push('type = @type');
    if (search) where.push('(summary LIKE @search OR actor_id = @raw OR target_id = @raw)');
    const params = { guildId, type, search: `%${search || ''}%`, raw: search || '', limit, offset };
    const rows = get().prepare(`SELECT * FROM event_logs WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`)
      .all(params).map((r) => ({ ...r, data: parse(r.data, {}) }));
    const total = get().prepare(`SELECT COUNT(*) AS c FROM event_logs WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  purgeOlderThan(ms) {
    return get().prepare('DELETE FROM event_logs WHERE created_at < ?').run(ms).changes;
  },
};

const audit = {
  insert(d) {
    get().prepare(`INSERT INTO audit_log (guild_id, user_id, user_tag, action, module, key, old_value, new_value, ip, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(d.guild_id || null, d.user_id || null, d.user_tag || null, d.action, d.module || null,
      d.key || null, d.old_value === undefined ? null : json(d.old_value), d.new_value === undefined ? null : json(d.new_value), d.ip || null, Date.now());
  },
  list(guildId, { module, userId, limit = 50, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (module) where.push('module = @module');
    if (userId) where.push('user_id = @userId');
    const params = { guildId, module, userId, limit, offset };
    const rows = get().prepare(`SELECT * FROM audit_log WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`)
      .all(params).map((r) => ({ ...r, old_value: parse(r.old_value), new_value: parse(r.new_value) }));
    const total = get().prepare(`SELECT COUNT(*) AS c FROM audit_log WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
};

const security = {
  insert(d) {
    get().prepare('INSERT INTO security_log (type, user_id, ip, user_agent, details, created_at) VALUES (?,?,?,?,?,?)')
      .run(d.type, d.user_id || null, d.ip || null, d.user_agent || null, d.details ? json(d.details) : null, Date.now());
  },
  list({ limit = 100, offset = 0 } = {}) {
    const rows = get().prepare('SELECT * FROM security_log ORDER BY id DESC LIMIT ? OFFSET ?').all(limit, offset)
      .map((r) => ({ ...r, details: parse(r.details) }));
    const total = get().prepare('SELECT COUNT(*) AS c FROM security_log').get().c;
    return { rows, total };
  },
  purgeOlderThan(ms) {
    return get().prepare('DELETE FROM security_log WHERE created_at < ?').run(ms).changes;
  },
};

module.exports = { eventLogs, audit, security };
