'use strict';

const { get } = require('../index');

module.exports = {
  upsert(user) {
    const now = Date.now();
    get().prepare(`INSERT INTO users (id, username, global_name, avatar, created_at, last_login_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET username=excluded.username, global_name=excluded.global_name,
        avatar=excluded.avatar, last_login_at=excluded.last_login_at`)
      .run(user.id, user.username, user.global_name || null, user.avatar || null, now, now);
  },
  find(id) {
    return get().prepare('SELECT * FROM users WHERE id = ?').get(id);
  },
  count() {
    return get().prepare('SELECT COUNT(*) AS c FROM users').get().c;
  },
};
