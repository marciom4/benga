'use strict';

const { get } = require('../index');

const channels = {
  get(guildId, userId) {
    return get().prepare('SELECT * FROM farm_channels WHERE guild_id = ? AND user_id = ?').get(guildId, userId) || null;
  },
  byChannel(channelId) {
    return get().prepare('SELECT * FROM farm_channels WHERE channel_id = ?').get(channelId) || null;
  },
  set(guildId, userId, channelId) {
    get().prepare(`INSERT INTO farm_channels (guild_id, user_id, channel_id, created_at) VALUES (?,?,?,?)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET channel_id = excluded.channel_id, status_message_id = NULL`).run(guildId, userId, channelId, Date.now());
  },
  setStatusMessage(guildId, userId, messageId) {
    get().prepare('UPDATE farm_channels SET status_message_id = ? WHERE guild_id = ? AND user_id = ?').run(messageId, guildId, userId);
  },
  remove(guildId, userId) {
    get().prepare('DELETE FROM farm_channels WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  },
  count(guildId) {
    return get().prepare('SELECT COUNT(*) AS c FROM farm_channels WHERE guild_id = ?').get(guildId).c;
  },
};

const entries = {
  create(d) {
    const info = get().prepare(`INSERT INTO farm_entries (guild_id, user_id, user_tag, item, quantity, note, status, channel_id, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(d.guild_id, d.user_id, d.user_tag, d.item, d.quantity, d.note || null, d.status, d.channel_id || null, Date.now());
    return entries.find(info.lastInsertRowid);
  },
  find(id) {
    return get().prepare('SELECT * FROM farm_entries WHERE id = ?').get(id) || null;
  },
  setMessage(id, channelId, messageId) {
    get().prepare('UPDATE farm_entries SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id);
  },
  decide(id, status, reviewerId, reviewerTag) {
    return get().prepare(`UPDATE farm_entries SET status = ?, reviewer_id = ?, reviewer_tag = ?, decided_at = ? WHERE id = ? AND status = 'pending'`)
      .run(status, reviewerId, reviewerTag, Date.now(), id).changes;
  },
  list(guildId, { status, userId, search, since, until, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (status) where.push('status = @status');
    if (userId) where.push('user_id = @userId');
    if (search) where.push('(user_tag LIKE @like OR user_id = @raw OR item LIKE @like)');
    if (since) where.push('created_at >= @since');
    if (until) where.push('created_at < @until');
    const params = { guildId, status, userId, like: `%${search || ''}%`, raw: search || '', since, until, limit, offset };
    const w = where.join(' AND ');
    const rows = get().prepare(`SELECT * FROM farm_entries WHERE ${w} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM farm_entries WHERE ${w}`).get(params).c;
    return { rows, total };
  },
  counts(guildId, since = 0) {
    const out = { total: 0, pending: 0, approved: 0, rejected: 0 };
    for (const r of get().prepare('SELECT status, COUNT(*) AS c FROM farm_entries WHERE guild_id = ? AND created_at >= ? GROUP BY status').all(guildId, since)) {
      out[r.status] = r.c;
      out.total += r.c;
    }
    return out;
  },
  /** Soma aprovada por membro e item num período. */
  totals(guildId, since, until = Date.now() + 1) {
    return get().prepare(`SELECT user_id, MAX(user_tag) AS user_tag, item, SUM(quantity) AS quantity, COUNT(*) AS entries FROM farm_entries
      WHERE guild_id = ? AND status = 'approved' AND created_at >= ? AND created_at < ? GROUP BY user_id, item`).all(guildId, since, until);
  },
  userTotals(guildId, userId, since, until = Date.now() + 1) {
    const rows = get().prepare(`SELECT item, status, SUM(quantity) AS quantity FROM farm_entries
      WHERE guild_id = ? AND user_id = ? AND created_at >= ? AND created_at < ? AND status IN ('approved','pending') GROUP BY item, status`).all(guildId, userId, since, until);
    const out = {};
    for (const r of rows) {
      out[r.item] ??= { approved: 0, pending: 0 };
      out[r.item][r.status] = r.quantity;
    }
    return out;
  },
};

module.exports = { channels, entries };
