'use strict';

const { get, parse, json } = require('../index');

const mapReg = (r) => r && ({ ...r, answers: parse(r.answers, []), approvals: parse(r.approvals, []) });

const questions = {
  list(guildId) {
    return get().prepare('SELECT * FROM registration_questions WHERE guild_id = ? ORDER BY position, id').all(guildId)
      .map((q) => ({ ...q, required: !!q.required }));
  },
  replaceAll(guildId, list) {
    const db = get();
    db.transaction(() => {
      db.prepare('DELETE FROM registration_questions WHERE guild_id = ?').run(guildId);
      const ins = db.prepare(`INSERT INTO registration_questions (guild_id, label, placeholder, style, required, min_length, max_length, position)
        VALUES (?,?,?,?,?,?,?,?)`);
      list.forEach((q, i) => ins.run(guildId, q.label, q.placeholder || null, q.style, q.required ? 1 : 0, q.min_length || 0, q.max_length || 400, i));
    })();
    return this.list(guildId);
  },
};

const registrations = {
  create(d) {
    const info = get().prepare(`INSERT INTO registrations (guild_id, user_id, user_tag, answers, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(d.guild_id, d.user_id, d.user_tag, json(d.answers), d.status || 'pending', Date.now());
    return this.find(info.lastInsertRowid);
  },
  find(id) {
    return mapReg(get().prepare('SELECT * FROM registrations WHERE id = ?').get(id));
  },
  latestForUser(guildId, userId) {
    return mapReg(get().prepare('SELECT * FROM registrations WHERE guild_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1').get(guildId, userId));
  },
  setReviewMessage(id, channelId, messageId) {
    get().prepare('UPDATE registrations SET review_channel_id = ?, review_message_id = ? WHERE id = ?').run(channelId, messageId, id);
  },
  setApprovals(id, approvals) {
    get().prepare('UPDATE registrations SET approvals = ? WHERE id = ?').run(json(approvals), id);
  },
  decide(id, { status, reviewerId, reviewerTag, reason }) {
    return get().prepare(`UPDATE registrations SET status = ?, reviewer_id = ?, reviewer_tag = ?, reason = ?, reviewed_at = ?
      WHERE id = ? AND status = 'pending'`).run(status, reviewerId, reviewerTag, reason || null, Date.now(), id).changes;
  },
  list(guildId, { status, search, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (status) where.push('status = @status');
    if (search) where.push('(user_tag LIKE @search OR user_id = @raw OR answers LIKE @search)');
    const params = { guildId, status, search: `%${search || ''}%`, raw: search || '', limit, offset };
    const rows = get().prepare(`SELECT * FROM registrations WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params).map(mapReg);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM registrations WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  counts(guildId) {
    return get().prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) AS approved,
      SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END) AS rejected
      FROM registrations WHERE guild_id = ?`).get(guildId);
  },
};

module.exports = { questions, registrations };
