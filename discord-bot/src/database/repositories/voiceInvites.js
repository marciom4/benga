'use strict';

const { get } = require('../index');

const tempVoice = {
  add(guildId, channelId, ownerId) {
    get().prepare('INSERT OR REPLACE INTO temp_voice (channel_id, guild_id, owner_id, created_at) VALUES (?, ?, ?, ?)').run(channelId, guildId, ownerId, Date.now());
  },
  find(channelId) {
    return get().prepare('SELECT * FROM temp_voice WHERE channel_id = ?').get(channelId) || null;
  },
  ofGuild(guildId) {
    return get().prepare('SELECT * FROM temp_voice WHERE guild_id = ?').all(guildId);
  },
  setOwner(channelId, ownerId) {
    get().prepare('UPDATE temp_voice SET owner_id = ? WHERE channel_id = ?').run(ownerId, channelId);
  },
  remove(channelId) {
    get().prepare('DELETE FROM temp_voice WHERE channel_id = ?').run(channelId);
  },
};

const inviteJoins = {
  record(row) {
    return get().prepare(`INSERT INTO invite_joins (guild_id, user_id, user_tag, inviter_id, inviter_tag, code, fake, joined_at)
      VALUES (@guild_id, @user_id, @user_tag, @inviter_id, @inviter_tag, @code, @fake, @joined_at)`).run({ inviter_id: null, inviter_tag: null, code: null, fake: 0, joined_at: Date.now(), ...row }).lastInsertRowid;
  },
  markLeft(guildId, userId) {
    const row = get().prepare('SELECT * FROM invite_joins WHERE guild_id = ? AND user_id = ? AND left_at IS NULL ORDER BY id DESC LIMIT 1').get(guildId, userId);
    if (row) get().prepare('UPDATE invite_joins SET left_at = ? WHERE id = ?').run(Date.now(), row.id);
    return row || null;
  },
  lastOf(guildId, userId) {
    return get().prepare('SELECT * FROM invite_joins WHERE guild_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1').get(guildId, userId) || null;
  },
  /** Convites por pessoa: válidos = ficou e não é fake. Quem entrou de novo conta só uma vez. */
  statsOf(guildId, inviterId) {
    return get().prepare(`SELECT COUNT(DISTINCT user_id) AS total,
      COUNT(DISTINCT CASE WHEN left_at IS NULL AND fake = 0 THEN user_id END) AS valid,
      COUNT(DISTINCT CASE WHEN left_at IS NOT NULL THEN user_id END) AS left_count,
      COUNT(DISTINCT CASE WHEN fake = 1 THEN user_id END) AS fake
      FROM invite_joins WHERE guild_id = ? AND inviter_id = ?`).get(guildId, inviterId);
  },
  top(guildId, { since = 0, limit = 25, offset = 0 } = {}) {
    const rows = get().prepare(`SELECT inviter_id, MAX(inviter_tag) AS inviter_tag, COUNT(DISTINCT user_id) AS total,
      COUNT(DISTINCT CASE WHEN left_at IS NULL AND fake = 0 THEN user_id END) AS valid,
      COUNT(DISTINCT CASE WHEN left_at IS NOT NULL THEN user_id END) AS left_count,
      COUNT(DISTINCT CASE WHEN fake = 1 THEN user_id END) AS fake
      FROM invite_joins WHERE guild_id = ? AND inviter_id IS NOT NULL AND joined_at >= ?
      GROUP BY inviter_id ORDER BY valid DESC, total DESC LIMIT ? OFFSET ?`).all(guildId, since, limit, offset);
    const total = get().prepare('SELECT COUNT(DISTINCT inviter_id) AS c FROM invite_joins WHERE guild_id = ? AND inviter_id IS NOT NULL AND joined_at >= ?').get(guildId, since).c;
    return { rows, total };
  },
  recent(guildId, limit = 30) {
    return get().prepare('SELECT * FROM invite_joins WHERE guild_id = ? ORDER BY id DESC LIMIT ?').all(guildId, limit);
  },
  sources(guildId, since = 0) {
    return get().prepare(`SELECT CASE WHEN inviter_id IS NULL THEN COALESCE(code, 'desconhecido') ELSE 'convite' END AS source, COUNT(*) AS c
      FROM invite_joins WHERE guild_id = ? AND joined_at >= ? GROUP BY source`).all(guildId, since);
  },
};

module.exports = { tempVoice, inviteJoins };
