'use strict';

const { get } = require('../index');

const actions = {
  create(d) {
    const info = get().prepare(`INSERT INTO actions (guild_id, name, size, creator_id, creator_tag, status, created_at) VALUES (?,?,?,?,?, 'open', ?)`)
      .run(d.guild_id, d.name, d.size, d.creator_id, d.creator_tag, Date.now());
    return actions.find(info.lastInsertRowid);
  },
  find(id) {
    const a = get().prepare('SELECT * FROM actions WHERE id = ?').get(id);
    if (!a) return null;
    a.participants = get().prepare('SELECT user_id, user_tag, joined_at FROM action_participants WHERE action_id = ? ORDER BY joined_at').all(id);
    return a;
  },
  setMessage(id, channelId, messageId) {
    get().prepare('UPDATE actions SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id);
  },
  /** Entra ou sai. Devolve 'joined', 'left' ou 'full'. */
  toggle(id, userId, userTag, max) {
    const db = get();
    return db.transaction(() => {
      const exists = db.prepare('SELECT 1 FROM action_participants WHERE action_id = ? AND user_id = ?').get(id, userId);
      if (exists) { db.prepare('DELETE FROM action_participants WHERE action_id = ? AND user_id = ?').run(id, userId); return 'left'; }
      const n = db.prepare('SELECT COUNT(*) AS c FROM action_participants WHERE action_id = ?').get(id).c;
      if (max && n >= max) return 'full';
      db.prepare('INSERT INTO action_participants (action_id, user_id, user_tag, joined_at) VALUES (?,?,?,?)').run(id, userId, userTag, Date.now());
      return 'joined';
    })();
  },
  finish(id, status, by) {
    return get().prepare(`UPDATE actions SET status = ?, ended_by = ?, ended_at = ? WHERE id = ? AND status = 'open'`).run(status, by, Date.now(), id).changes;
  },
  open(guildId) {
    return get().prepare(`SELECT id FROM actions WHERE guild_id = ? AND status = 'open'`).all(guildId).map((r) => r.id);
  },
  list(guildId, { status, size, search, since, limit = 25, offset = 0 } = {}) {
    const where = ['a.guild_id = @guildId'];
    if (status) where.push('a.status = @status');
    if (size) where.push('a.size = @size');
    if (since) where.push('a.created_at >= @since');
    if (search) where.push('(a.name LIKE @like OR a.creator_tag LIKE @like OR EXISTS (SELECT 1 FROM action_participants p WHERE p.action_id = a.id AND (p.user_tag LIKE @like OR p.user_id = @raw)))');
    const params = { guildId, status, size, since, like: `%${search || ''}%`, raw: search || '', limit, offset };
    const w = where.join(' AND ');
    const rows = get().prepare(`SELECT a.*, (SELECT COUNT(*) FROM action_participants p WHERE p.action_id = a.id) AS participant_count
      FROM actions a WHERE ${w} ORDER BY a.id DESC LIMIT @limit OFFSET @offset`).all(params);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM actions a WHERE ${w}`).get(params).c;
    return { rows, total };
  },
  summary(guildId, since = 0) {
    const out = { total: 0, open: 0, won: 0, lost: 0, cancelled: 0, bySize: {} };
    for (const r of get().prepare('SELECT size, status, COUNT(*) AS c FROM actions WHERE guild_id = ? AND created_at >= ? GROUP BY size, status').all(guildId, since)) {
      out[r.status] = (out[r.status] || 0) + r.c;
      if (r.status !== 'cancelled') out.total += r.c;
      out.bySize[r.size] ??= { total: 0, won: 0, lost: 0 };
      if (r.status !== 'cancelled') out.bySize[r.size].total += r.c;
      if (r.status === 'won' || r.status === 'lost') out.bySize[r.size][r.status] += r.c;
    }
    return out;
  },
  /** Ranking de membros: participações, vitórias e derrotas (ações encerradas). */
  ranking(guildId, since = 0, limit = 50) {
    return get().prepare(`SELECT p.user_id, MAX(p.user_tag) AS user_tag, COUNT(*) AS played,
        SUM(CASE WHEN a.status = 'won' THEN 1 ELSE 0 END) AS won, SUM(CASE WHEN a.status = 'lost' THEN 1 ELSE 0 END) AS lost
      FROM action_participants p JOIN actions a ON a.id = p.action_id
      WHERE a.guild_id = ? AND a.created_at >= ? AND a.status IN ('won','lost')
      GROUP BY p.user_id ORDER BY played DESC, won DESC LIMIT ?`).all(guildId, since, limit);
  },
};

module.exports = actions;
