'use strict';

const { get } = require('../index');

const absences = {
  create(d) {
    const info = get().prepare(`INSERT INTO absences (guild_id, user_id, user_tag, form_id, form_name, response_id, role_id, starts_at, ends_at, reason, return_message, status, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?, 'scheduled', ?)`).run(d.guild_id, d.user_id, d.user_tag || null, d.form_id || null, d.form_name || null, d.response_id || null,
      d.role_id, d.starts_at, d.ends_at, d.reason || null, d.return_message || null, Date.now());
    return this.find(info.lastInsertRowid);
  },
  find(id) {
    return get().prepare('SELECT * FROM absences WHERE id = ?').get(id);
  },
  /** The member's absence that is scheduled or running, if any. */
  current(guildId, userId) {
    return get().prepare(`SELECT * FROM absences WHERE guild_id = ? AND user_id = ? AND status IN ('scheduled','active') ORDER BY starts_at LIMIT 1`).get(guildId, userId);
  },
  dueToStart(now = Date.now()) {
    return get().prepare(`SELECT * FROM absences WHERE status = 'scheduled' AND starts_at <= ? ORDER BY starts_at LIMIT 100`).all(now);
  },
  dueToEnd(now = Date.now()) {
    return get().prepare(`SELECT * FROM absences WHERE status = 'active' AND ends_at <= ? ORDER BY ends_at LIMIT 100`).all(now);
  },
  /** Moves to a new status only from the expected one, so two runs never handle the same absence twice. */
  transition(id, from, to, { by = null } = {}) {
    const now = Date.now();
    const sets = to === 'active' ? 'started_at = @now' : 'ended_at = @now, ended_by = @by';
    return get().prepare(`UPDATE absences SET status = @to, ${sets} WHERE id = @id AND status = @from`).run({ id, from, to, now, by }).changes;
  },
  list(guildId, { status, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (status) where.push('status = @status');
    const params = { guildId, status, limit, offset };
    const order = status === 'ended' || status === 'cancelled' ? 'COALESCE(ended_at, ends_at) DESC' : 'starts_at ASC';
    const rows = get().prepare(`SELECT * FROM absences WHERE ${where.join(' AND ')} ORDER BY ${order}, id DESC LIMIT @limit OFFSET @offset`).all(params);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM absences WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  counts(guildId) {
    return get().prepare(`SELECT
      SUM(CASE WHEN status='scheduled' THEN 1 ELSE 0 END) AS scheduled,
      SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS active,
      SUM(CASE WHEN status IN ('ended','cancelled') THEN 1 ELSE 0 END) AS ended
      FROM absences WHERE guild_id = ?`).get(guildId);
  },
};

module.exports = { absences };
