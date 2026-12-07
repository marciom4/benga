'use strict';

const { get } = require('../index');

const cases = {
  create(d) {
    const db = get();
    return db.transaction(() => {
      const next = db.prepare('SELECT COALESCE(MAX(case_number), 0) + 1 AS n FROM mod_cases WHERE guild_id = ?').get(d.guild_id).n;
      const info = db.prepare(`INSERT INTO mod_cases (guild_id, case_number, action, user_id, user_tag, moderator_id, moderator_tag,
        reason, duration, source, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(d.guild_id, next, d.action, d.user_id, d.user_tag || null, d.moderator_id || null, d.moderator_tag || null,
          d.reason || null, d.duration || null, d.source || 'command', Date.now());
      return db.prepare('SELECT * FROM mod_cases WHERE id = ?').get(info.lastInsertRowid);
    })();
  },
  list(guildId, { action, userId, search, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (action) where.push('action = @action');
    if (userId) where.push('user_id = @userId');
    if (search) where.push('(user_tag LIKE @search OR moderator_tag LIKE @search OR reason LIKE @search OR user_id = @raw)');
    const params = { guildId, action, userId, search: `%${search || ''}%`, raw: search || '', limit, offset };
    const rows = get().prepare(`SELECT * FROM mod_cases WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM mod_cases WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  countsByAction(guildId) {
    return get().prepare('SELECT action, COUNT(*) AS count FROM mod_cases WHERE guild_id = ? GROUP BY action').all(guildId);
  },
};

const warnings = {
  create(d) {
    const info = get().prepare(`INSERT INTO warnings (guild_id, user_id, moderator_id, reason, case_id, created_at)
      VALUES (?,?,?,?,?,?)`).run(d.guild_id, d.user_id, d.moderator_id, d.reason || null, d.case_id || null, Date.now());
    return get().prepare('SELECT * FROM warnings WHERE id = ?').get(info.lastInsertRowid);
  },
  active(guildId, userId) {
    return get().prepare('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? AND active = 1 ORDER BY id DESC').all(guildId, userId);
  },
  countActive(guildId, userId) {
    return get().prepare('SELECT COUNT(*) AS c FROM warnings WHERE guild_id = ? AND user_id = ? AND active = 1').get(guildId, userId).c;
  },
  find(guildId, id) {
    return get().prepare('SELECT * FROM warnings WHERE guild_id = ? AND id = ?').get(guildId, id);
  },
  remove(guildId, id, removedBy) {
    return get().prepare('UPDATE warnings SET active = 0, removed_by = ?, removed_at = ? WHERE guild_id = ? AND id = ? AND active = 1')
      .run(removedBy, Date.now(), guildId, id).changes;
  },
  clear(guildId, userId, removedBy) {
    return get().prepare('UPDATE warnings SET active = 0, removed_by = ?, removed_at = ? WHERE guild_id = ? AND user_id = ? AND active = 1')
      .run(removedBy, Date.now(), guildId, userId).changes;
  },
  list(guildId, { limit = 25, offset = 0, active = true } = {}) {
    const rows = get().prepare(`SELECT * FROM warnings WHERE guild_id = ? AND active = ? ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(guildId, active ? 1 : 0, limit, offset);
    const total = get().prepare('SELECT COUNT(*) AS c FROM warnings WHERE guild_id = ? AND active = ?').get(guildId, active ? 1 : 0).c;
    return { rows, total };
  },
};

module.exports = { cases, warnings };
