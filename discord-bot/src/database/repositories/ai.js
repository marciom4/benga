'use strict';

const { get } = require('../index');

const ai = {
  usage(guildId, day) {
    return get().prepare('SELECT * FROM ai_usage WHERE guild_id = ? AND day = ?').get(guildId, day)
      || { guild_id: guildId, day, requests: 0, input_tokens: 0, output_tokens: 0 };
  },
  /** Atomically reserves one request if the guild is still under `limit` today. Returns true on success. */
  reserve(guildId, day, limit) {
    const db = get();
    return db.transaction(() => {
      db.prepare('INSERT OR IGNORE INTO ai_usage (guild_id, day) VALUES (?, ?)').run(guildId, day);
      return db.prepare('UPDATE ai_usage SET requests = requests + 1 WHERE guild_id = ? AND day = ? AND requests < ?')
        .run(guildId, day, limit).changes > 0;
    })();
  },
  addTokens(guildId, day, input, output) {
    get().prepare('UPDATE ai_usage SET input_tokens = input_tokens + ?, output_tokens = output_tokens + ? WHERE guild_id = ? AND day = ?')
      .run(input || 0, output || 0, guildId, day);
  },
  history(guildId, days = 14) {
    return get().prepare('SELECT * FROM ai_usage WHERE guild_id = ? ORDER BY day DESC LIMIT ?').all(guildId, days);
  },
  addEvent(e) {
    const r = get().prepare(`INSERT INTO ai_events (guild_id, kind, user_id, channel_id, message_id, severity, summary, created_at)
      VALUES (@guild_id, @kind, @user_id, @channel_id, @message_id, @severity, @summary, @created_at)`).run({
      user_id: null, channel_id: null, message_id: null, severity: null, summary: null, created_at: Date.now(), ...e,
    });
    return r.lastInsertRowid;
  },
  events(guildId, { kind, limit = 50 } = {}) {
    if (kind) return get().prepare('SELECT * FROM ai_events WHERE guild_id = ? AND kind = ? ORDER BY id DESC LIMIT ?').all(guildId, kind, limit);
    return get().prepare('SELECT * FROM ai_events WHERE guild_id = ? ORDER BY id DESC LIMIT ?').all(guildId, limit);
  },
  purgeOlderThan(ms) {
    const db = get();
    const a = db.prepare('DELETE FROM ai_events WHERE created_at < ?').run(ms).changes;
    db.prepare('DELETE FROM ai_usage WHERE day < ?').run(new Date(ms).toISOString().slice(0, 10));
    return a;
  },
};

module.exports = ai;
