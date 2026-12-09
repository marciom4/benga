'use strict';

const { get, parse, json } = require('../index');

const mapForm = (r) => r && ({
  ...r,
  message: parse(r.message, {}),
  button: parse(r.button, {}),
  questions: parse(r.questions, []),
  reviewer_roles: parse(r.reviewer_roles, []),
  approved_roles: parse(r.approved_roles, []),
  removed_roles: parse(r.removed_roles, []),
  absence: { enabled: false, ...parse(r.absence, {}) },
  kind: r.kind || 'form',
  setup: parse(r.setup, {}),
  mention_reviewers: !!r.mention_reviewers,
  dm_result: !!r.dm_result,
  enabled: !!r.enabled,
});
const mapResponse = (r) => r && ({ ...r, answers: parse(r.answers, []), meta: parse(r.meta, {}) });

const forms = {
  list(guildId, { kind } = {}) {
    return get().prepare(`SELECT f.*,
        (SELECT COUNT(*) FROM form_responses r WHERE r.form_id = f.id) AS response_count,
        (SELECT COUNT(*) FROM form_responses r WHERE r.form_id = f.id AND r.status = 'pending') AS pending_count
      FROM forms f WHERE f.guild_id = ?${kind ? ' AND f.kind = ?' : ''} ORDER BY f.id`).all(...(kind ? [guildId, kind] : [guildId])).map(mapForm);
  },
  find(guildId, id) {
    return mapForm(get().prepare('SELECT * FROM forms WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  save(guildId, d) {
    const now = Date.now();
    const values = [
      d.name, d.channel_id || null, json(d.message), json(d.button), d.modal_title || null, json(d.questions), d.mode,
      d.review_channel_id || null, json(d.reviewer_roles), d.mention_reviewers ? 1 : 0, json(d.approved_roles), json(d.removed_roles),
      d.dm_result ? 1 : 0, d.cooldown_minutes || 0, d.enabled ? 1 : 0, json(d.absence || { enabled: false }), json(d.setup || {}),
    ];
    if (d.id) {
      get().prepare(`UPDATE forms SET name=?, channel_id=?, message=?, button=?, modal_title=?, questions=?, mode=?, review_channel_id=?,
        reviewer_roles=?, mention_reviewers=?, approved_roles=?, removed_roles=?, dm_result=?, cooldown_minutes=?, enabled=?, absence=?, setup=?, updated_at=?
        WHERE guild_id=? AND id=?`).run(...values, now, guildId, d.id);
      return this.find(guildId, d.id);
    }
    const info = get().prepare(`INSERT INTO forms (name, channel_id, message, button, modal_title, questions, mode, review_channel_id,
        reviewer_roles, mention_reviewers, approved_roles, removed_roles, dm_result, cooldown_minutes, enabled, absence, setup, created_at, updated_at, guild_id, kind)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...values, now, now, guildId, d.kind === 'set' ? 'set' : 'form');
    return this.find(guildId, info.lastInsertRowid);
  },
  setMessage(id, channelId, messageId) {
    get().prepare('UPDATE forms SET channel_id = ?, message_id = ?, updated_at = ? WHERE id = ?').run(channelId, messageId, Date.now(), id);
  },
  remove(guildId, id) {
    return get().prepare('DELETE FROM forms WHERE guild_id = ? AND id = ?').run(guildId, id).changes;
  },
};

const responses = {
  create(d) {
    const info = get().prepare(`INSERT INTO form_responses (form_id, form_name, guild_id, user_id, user_tag, answers, status, meta, kind, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(d.form_id, d.form_name, d.guild_id, d.user_id, d.user_tag, json(d.answers), d.status, json(d.meta || {}), d.kind === 'set' ? 'set' : 'form', Date.now());
    return this.find(info.lastInsertRowid);
  },
  find(id) {
    return mapResponse(get().prepare('SELECT * FROM form_responses WHERE id = ?').get(id));
  },
  latestForUser(formId, userId) {
    return mapResponse(get().prepare('SELECT * FROM form_responses WHERE form_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1').get(formId, userId));
  },
  setReviewMessage(id, channelId, messageId) {
    get().prepare('UPDATE form_responses SET review_channel_id = ?, review_message_id = ? WHERE id = ?').run(channelId, messageId, id);
  },
  decide(id, { status, reviewerId, reviewerTag, reason }) {
    return get().prepare(`UPDATE form_responses SET status = ?, reviewer_id = ?, reviewer_tag = ?, reason = ?, reviewed_at = ?
      WHERE id = ? AND status = 'pending'`).run(status, reviewerId, reviewerTag, reason || null, Date.now(), id).changes;
  },
  list(guildId, { formId, status, search, kind, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (kind) where.push('kind = @kind');
    if (formId) where.push('form_id = @formId');
    if (status) where.push('status = @status');
    if (search) where.push('(user_tag LIKE @search OR user_id = @raw OR answers LIKE @search)');
    const params = { guildId, formId, status, kind, search: `%${search || ''}%`, raw: search || '', limit, offset };
    const rows = get().prepare(`SELECT * FROM form_responses WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params).map(mapResponse);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM form_responses WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  counts(guildId, { formId, kind } = {}) {
    const where = ['guild_id = @guildId'];
    if (formId) where.push('form_id = @formId');
    if (kind) where.push('kind = @kind');
    return get().prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) AS approved,
      SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END) AS rejected,
      SUM(CASE WHEN status='received' THEN 1 ELSE 0 END) AS received
      FROM form_responses WHERE ${where.join(' AND ')}`).get({ guildId, formId, kind });
  },
  /** Approved sets per recruiter (most first). */
  recruiters(guildId, { limit = 10 } = {}) {
    return get().prepare(`SELECT json_extract(meta, '$.set.recruiter_id') AS user_id, MAX(json_extract(meta, '$.set.recruiter_tag')) AS user_tag,
        COUNT(*) AS total, MAX(created_at) AS last_at
      FROM form_responses WHERE guild_id = ? AND kind = 'set' AND status = 'approved' AND json_extract(meta, '$.set.recruiter_id') IS NOT NULL
      GROUP BY user_id ORDER BY total DESC, last_at DESC LIMIT ?`).all(guildId, limit);
  },
};

module.exports = { forms, responses };
