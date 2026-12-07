'use strict';

const { get, parse, json } = require('../index');

module.exports = {
  upsert(guild) {
    get().prepare(`INSERT INTO guilds (id, name, icon, owner_id, member_count, joined_at, active)
      VALUES (@id, @name, @icon, @owner_id, @member_count, @joined_at, 1)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, icon=excluded.icon, owner_id=excluded.owner_id,
        member_count=excluded.member_count, active=1, left_at=NULL`).run({
      id: guild.id,
      name: guild.name,
      icon: guild.icon || null,
      owner_id: guild.ownerId || null,
      member_count: guild.memberCount || 0,
      joined_at: guild.joinedTimestamp || Date.now(),
    });
  },
  markLeft(id) {
    get().prepare('UPDATE guilds SET active = 0, left_at = ? WHERE id = ?').run(Date.now(), id);
  },
  find(id) {
    return get().prepare('SELECT * FROM guilds WHERE id = ?').get(id);
  },
};

module.exports.settings = {
  get(guildId, module) {
    const row = get().prepare('SELECT data FROM guild_settings WHERE guild_id = ? AND module = ?').get(guildId, module);
    return row ? parse(row.data, null) : null;
  },
  all(guildId) {
    const rows = get().prepare('SELECT module, data FROM guild_settings WHERE guild_id = ?').all(guildId);
    return Object.fromEntries(rows.map((r) => [r.module, parse(r.data, {})]));
  },
  set(guildId, module, data, userId = null) {
    get().prepare(`INSERT INTO guild_settings (guild_id, module, data, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(guild_id, module) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at, updated_by=excluded.updated_by`)
      .run(guildId, module, json(data), Date.now(), userId);
  },
};

module.exports.dashboardPermissions = {
  list(guildId) {
    return get().prepare('SELECT * FROM dashboard_permissions WHERE guild_id = ?').all(guildId)
      .map((r) => ({ ...r, modules: parse(r.modules, []) }));
  },
  set(guildId, roleId, modules) {
    get().prepare(`INSERT INTO dashboard_permissions (guild_id, role_id, modules, created_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(guild_id, role_id) DO UPDATE SET modules=excluded.modules`).run(guildId, roleId, json(modules), Date.now());
  },
  remove(guildId, roleId) {
    return get().prepare('DELETE FROM dashboard_permissions WHERE guild_id = ? AND role_id = ?').run(guildId, roleId).changes;
  },
};
