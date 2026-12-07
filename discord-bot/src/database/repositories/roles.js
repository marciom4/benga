'use strict';

const { get, parse, json } = require('../index');

const mapPanel = (r) => r && ({ ...r, message: parse(r.message, {}), roles: parse(r.roles, []) });

const panels = {
  list(guildId) {
    return get().prepare('SELECT * FROM role_panels WHERE guild_id = ? ORDER BY id').all(guildId).map(mapPanel);
  },
  find(guildId, id) {
    return mapPanel(get().prepare('SELECT * FROM role_panels WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  findById(id) {
    return mapPanel(get().prepare('SELECT * FROM role_panels WHERE id = ?').get(id));
  },
  findByMessage(messageId) {
    return mapPanel(get().prepare('SELECT * FROM role_panels WHERE message_id = ?').get(messageId));
  },
  save(guildId, d) {
    const now = Date.now();
    if (d.id) {
      get().prepare('UPDATE role_panels SET name=?, channel_id=?, type=?, mode=?, message=?, roles=?, updated_at=? WHERE guild_id=? AND id=?')
        .run(d.name, d.channel_id || null, d.type, d.mode, json(d.message), json(d.roles), now, guildId, d.id);
      return this.find(guildId, d.id);
    }
    const info = get().prepare(`INSERT INTO role_panels (guild_id, name, channel_id, type, mode, message, roles, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(guildId, d.name, d.channel_id || null, d.type, d.mode, json(d.message), json(d.roles), now, now);
    return this.find(guildId, info.lastInsertRowid);
  },
  setMessage(id, channelId, messageId) {
    get().prepare('UPDATE role_panels SET channel_id = ?, message_id = ?, updated_at = ? WHERE id = ?').run(channelId, messageId, Date.now(), id);
  },
  remove(guildId, id) {
    return get().prepare('DELETE FROM role_panels WHERE guild_id = ? AND id = ?').run(guildId, id).changes;
  },
};

const temp = {
  create(d) {
    const db = get();
    // Replace an existing active assignment of the same role for the same user.
    db.prepare('UPDATE temp_roles SET active = 0 WHERE guild_id = ? AND user_id = ? AND role_id = ? AND active = 1').run(d.guild_id, d.user_id, d.role_id);
    const info = db.prepare(`INSERT INTO temp_roles (guild_id, user_id, user_tag, role_id, expires_at, assigned_by, created_at)
      VALUES (?,?,?,?,?,?,?)`).run(d.guild_id, d.user_id, d.user_tag || null, d.role_id, d.expires_at, d.assigned_by || null, Date.now());
    return db.prepare('SELECT * FROM temp_roles WHERE id = ?').get(info.lastInsertRowid);
  },
  due(now = Date.now()) {
    return get().prepare('SELECT * FROM temp_roles WHERE active = 1 AND expires_at <= ? LIMIT 100').all(now);
  },
  deactivate(id) {
    get().prepare('UPDATE temp_roles SET active = 0 WHERE id = ?').run(id);
  },
  deactivateFor(guildId, userId, roleId) {
    return get().prepare('UPDATE temp_roles SET active = 0 WHERE guild_id = ? AND user_id = ? AND role_id = ? AND active = 1').run(guildId, userId, roleId).changes;
  },
  find(guildId, id) {
    return get().prepare('SELECT * FROM temp_roles WHERE guild_id = ? AND id = ?').get(guildId, id);
  },
  listActive(guildId) {
    return get().prepare('SELECT * FROM temp_roles WHERE guild_id = ? AND active = 1 ORDER BY expires_at').all(guildId);
  },
};

module.exports = { panels, temp };
