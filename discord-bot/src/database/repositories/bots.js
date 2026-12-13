'use strict';

const { get } = require('../index');

const map = (r) => r && ({ ...r, enabled: !!r.enabled });

const bots = {
  list() {
    return get().prepare('SELECT * FROM bots ORDER BY id').all().map(map);
  },
  find(id) {
    return map(get().prepare('SELECT * FROM bots WHERE id = ?').get(id));
  },
  findByApp(appId) {
    return map(get().prepare('SELECT * FROM bots WHERE app_id = ?').get(appId));
  },
  create({ app_id, name, avatar, token, created_by }) {
    const now = Date.now();
    const r = get().prepare(`INSERT INTO bots (app_id, name, avatar, token, enabled, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?, ?)`).run(app_id, name, avatar || null, token, created_by || null, now, now);
    return bots.find(r.lastInsertRowid);
  },
  update(id, fields) {
    const allowed = ['name', 'avatar', 'token', 'enabled', 'last_error', 'note'];
    const keys = Object.keys(fields).filter((k) => allowed.includes(k));
    if (!keys.length) return bots.find(id);
    const values = keys.map((k) => (k === 'enabled' ? (fields[k] ? 1 : 0) : fields[k]));
    get().prepare(`UPDATE bots SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...values, Date.now(), id);
    return bots.find(id);
  },
  remove(id) {
    return get().prepare('DELETE FROM bots WHERE id = ?').run(id).changes > 0;
  },
  count() {
    return get().prepare('SELECT COUNT(*) AS n FROM bots').get().n;
  },
};

module.exports = bots;
