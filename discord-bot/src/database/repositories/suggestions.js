'use strict';

const { get } = require('../index');

module.exports = {
  create(d) {
    const db = get();
    return db.transaction(() => {
      const next = db.prepare('SELECT COALESCE(MAX(number), 0) + 1 AS n FROM suggestions WHERE guild_id = ?').get(d.guild_id).n;
      const info = db.prepare(`INSERT INTO suggestions (guild_id, number, user_id, user_tag, title, content, anonymous, created_at)
        VALUES (?,?,?,?,?,?,?,?)`).run(d.guild_id, next, d.user_id, d.user_tag, d.title, d.content, d.anonymous ? 1 : 0, Date.now());
      return db.prepare('SELECT * FROM suggestions WHERE id = ?').get(info.lastInsertRowid);
    })();
  },
  find(id) {
    return get().prepare('SELECT * FROM suggestions WHERE id = ?').get(id);
  },
  findInGuild(guildId, id) {
    return get().prepare('SELECT * FROM suggestions WHERE guild_id = ? AND id = ?').get(guildId, id);
  },
  setMessage(id, channelId, messageId) {
    get().prepare('UPDATE suggestions SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id);
  },
  remove(id) {
    get().prepare('DELETE FROM suggestions WHERE id = ?').run(id);
  },
  /** Toggles a vote. Returns the updated suggestion. vote: 1 | -1 */
  vote(id, userId, vote) {
    const db = get();
    return db.transaction(() => {
      const existing = db.prepare('SELECT vote FROM suggestion_votes WHERE suggestion_id = ? AND user_id = ?').get(id, userId);
      let result;
      if (existing && existing.vote === vote) {
        db.prepare('DELETE FROM suggestion_votes WHERE suggestion_id = ? AND user_id = ?').run(id, userId);
        result = 'removed';
      } else {
        db.prepare(`INSERT INTO suggestion_votes (suggestion_id, user_id, vote) VALUES (?,?,?)
          ON CONFLICT(suggestion_id, user_id) DO UPDATE SET vote = excluded.vote`).run(id, userId, vote);
        result = existing ? 'changed' : 'added';
      }
      const counts = db.prepare(`SELECT SUM(CASE WHEN vote = 1 THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN vote = -1 THEN 1 ELSE 0 END) AS down
        FROM suggestion_votes WHERE suggestion_id = ?`).get(id);
      db.prepare('UPDATE suggestions SET upvotes = ?, downvotes = ? WHERE id = ?').run(counts.up || 0, counts.down || 0, id);
      return { result, suggestion: db.prepare('SELECT * FROM suggestions WHERE id = ?').get(id) };
    })();
  },
  decide(id, { status, userId, userTag, reason }) {
    return get().prepare(`UPDATE suggestions SET status = ?, decided_by = ?, decided_tag = ?, decision_reason = ?, decided_at = ?
      WHERE id = ?`).run(status, userId, userTag, reason || null, Date.now(), id).changes;
  },
  list(guildId, { status, search, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (status) where.push('status = @status');
    if (search) where.push('(title LIKE @search OR content LIKE @search OR user_tag LIKE @search)');
    const params = { guildId, status, search: `%${search || ''}%`, limit, offset };
    const rows = get().prepare(`SELECT * FROM suggestions WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM suggestions WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  counts(guildId) {
    return get().prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) AS approved,
      SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END) AS rejected FROM suggestions WHERE guild_id = ?`).get(guildId);
  },
};
