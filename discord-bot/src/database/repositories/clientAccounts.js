'use strict';

const { get } = require('../index');

const map = (r) => r && ({ ...r, enabled: !!r.enabled });
const toDb = (k, v) => (k === 'enabled' ? (v ? 1 : 0) : (k === 'modules' || k === 'guild_ids') ? (Array.isArray(v) ? JSON.stringify(v) : null) : v);
const FIELDS = ['username', 'password_hash', 'display_name', 'bot_id', 'plan', 'expires_at', 'notice', 'support', 'enabled', 'last_login_at', 'failed_logins', 'locked_until', 'modules', 'guild_ids'];

const accounts = {
  list() {
    return get().prepare('SELECT * FROM client_accounts ORDER BY id DESC').all().map(map);
  },
  find(id) {
    return map(get().prepare('SELECT * FROM client_accounts WHERE id = ?').get(id));
  },
  findByUsername(username) {
    return map(get().prepare('SELECT * FROM client_accounts WHERE username = ? COLLATE NOCASE').get(username));
  },
  create(data) {
    const now = Date.now();
    const r = get().prepare(`INSERT INTO client_accounts (username, password_hash, display_name, bot_id, plan, expires_at, notice, support, enabled, modules, created_by, created_at, updated_at)
      VALUES (@username, @password_hash, @display_name, @bot_id, @plan, @expires_at, @notice, @support, @enabled, @modules, @created_by, @created_at, @updated_at)`).run({
      display_name: null, bot_id: null, plan: null, expires_at: null, notice: null, support: null, created_by: null, ...data, modules: toDb('modules', data.modules), enabled: data.enabled === false ? 0 : 1, created_at: now, updated_at: now,
    });
    return accounts.find(r.lastInsertRowid);
  },
  update(id, fields) {
    const keys = Object.keys(fields).filter((k) => FIELDS.includes(k));
    if (!keys.length) return accounts.find(id);
    const values = keys.map((k) => toDb(k, fields[k]));
    get().prepare(`UPDATE client_accounts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...values, Date.now(), id);
    return accounts.find(id);
  },
  remove(id) {
    return get().prepare('DELETE FROM client_accounts WHERE id = ?').run(id).changes > 0;
  },
};

module.exports = accounts;
