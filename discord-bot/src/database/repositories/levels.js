'use strict';

const { get } = require('../index');

const levels = {
  find(guildId, userId) {
    return get().prepare('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?').get(guildId, userId) || null;
  },
  /** Soma XP (e mensagens/minutos de voz) e devolve a linha atualizada. */
  add(guildId, userId, { xp = 0, messages = 0, voice = 0, messageXpAt = null }) {
    const now = Date.now();
    get().prepare(`INSERT INTO levels (guild_id, user_id, xp, messages, voice_minutes, last_message_xp_at, updated_at) VALUES (@g, @u, @xp, @m, @v, @at, @now)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET xp = MAX(0, xp + @xp), messages = messages + @m, voice_minutes = voice_minutes + @v,
      last_message_xp_at = CASE WHEN @at > 0 THEN @at ELSE last_message_xp_at END, updated_at = @now`)
      .run({ g: guildId, u: userId, xp, m: messages, v: voice, at: messageXpAt ?? 0, now });
    return levels.find(guildId, userId);
  },
  setXp(guildId, userId, xp, level) {
    get().prepare(`INSERT INTO levels (guild_id, user_id, xp, level, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET xp = excluded.xp, level = excluded.level, updated_at = excluded.updated_at`).run(guildId, userId, xp, level, Date.now());
  },
  setLevel(guildId, userId, level) {
    get().prepare('UPDATE levels SET level = ? WHERE guild_id = ? AND user_id = ?').run(level, guildId, userId);
  },
  rank(guildId, userId) {
    const row = levels.find(guildId, userId);
    if (!row) return null;
    return get().prepare('SELECT COUNT(*) + 1 AS r FROM levels WHERE guild_id = ? AND xp > ?').get(guildId, row.xp).r;
  },
  top(guildId, { by = 'xp', limit = 10, offset = 0 } = {}) {
    const col = { xp: 'xp', messages: 'messages', voice: 'voice_minutes' }[by] || 'xp';
    const rows = get().prepare(`SELECT * FROM levels WHERE guild_id = ? AND ${col} > 0 ORDER BY ${col} DESC, updated_at ASC LIMIT ? OFFSET ?`).all(guildId, limit, offset);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM levels WHERE guild_id = ? AND ${col} > 0`).get(guildId).c;
    return { rows, total };
  },
  reset(guildId, userId = null) {
    if (userId) return get().prepare('DELETE FROM levels WHERE guild_id = ? AND user_id = ?').run(guildId, userId).changes;
    return get().prepare('DELETE FROM levels WHERE guild_id = ?').run(guildId).changes;
  },
};

const voiceTime = {
  add(guildId, userId, day, minutes = 1) {
    get().prepare(`INSERT INTO voice_time (guild_id, user_id, day, minutes) VALUES (?, ?, ?, ?)
      ON CONFLICT(guild_id, user_id, day) DO UPDATE SET minutes = minutes + excluded.minutes`).run(guildId, userId, day, minutes);
  },
  /** Ranking de tempo em call desde um dia (YYYY-MM-DD). */
  top(guildId, fromDay, { limit = 10, userIds = null } = {}) {
    if (userIds) {
      if (!userIds.length) return [];
      const marks = userIds.map(() => '?').join(',');
      return get().prepare(`SELECT user_id, SUM(minutes) AS minutes FROM voice_time WHERE guild_id = ? AND day >= ? AND user_id IN (${marks}) GROUP BY user_id ORDER BY minutes DESC LIMIT ?`).all(guildId, fromDay, ...userIds, limit);
    }
    return get().prepare('SELECT user_id, SUM(minutes) AS minutes FROM voice_time WHERE guild_id = ? AND day >= ? GROUP BY user_id ORDER BY minutes DESC LIMIT ?').all(guildId, fromDay, limit);
  },
  ofUser(guildId, userId, fromDay) {
    return get().prepare('SELECT COALESCE(SUM(minutes),0) AS m FROM voice_time WHERE guild_id = ? AND user_id = ? AND day >= ?').get(guildId, userId, fromDay).m;
  },
  purgeOlderThan(day) {
    return get().prepare('DELETE FROM voice_time WHERE day < ?').run(day).changes;
  },
};

module.exports = { levels, voiceTime };
