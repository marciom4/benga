'use strict';

const { get, parse, json } = require('../index');

const mapPanel = (r) => r && ({ ...r, message: parse(r.message, {}) });
const mapCategory = (r) => r && ({
  ...r,
  support_roles: parse(r.support_roles, []),
  welcome: parse(r.welcome, {}),
  questions: parse(r.questions, []),
});
const mapTicket = (r) => r && ({ ...r, answers: parse(r.answers, []), members: parse(r.members, []) });

const panels = {
  list(guildId) {
    return get().prepare('SELECT * FROM ticket_panels WHERE guild_id = ? ORDER BY id').all(guildId).map(mapPanel);
  },
  find(guildId, id) {
    return mapPanel(get().prepare('SELECT * FROM ticket_panels WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  findById(id) {
    return mapPanel(get().prepare('SELECT * FROM ticket_panels WHERE id = ?').get(id));
  },
  create(guildId, data) {
    const now = Date.now();
    const info = get().prepare(`INSERT INTO ticket_panels (guild_id, name, channel_id, style, placeholder, message, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(guildId, data.name, data.channel_id || null, data.style, data.placeholder || null, json(data.message), now, now);
    return this.find(guildId, info.lastInsertRowid);
  },
  update(guildId, id, data) {
    get().prepare(`UPDATE ticket_panels SET name=?, channel_id=?, style=?, placeholder=?, message=?, updated_at=? WHERE guild_id=? AND id=?`)
      .run(data.name, data.channel_id || null, data.style, data.placeholder || null, json(data.message), Date.now(), guildId, id);
    return this.find(guildId, id);
  },
  setMessage(id, channelId, messageId) {
    get().prepare('UPDATE ticket_panels SET channel_id = ?, message_id = ?, updated_at = ? WHERE id = ?').run(channelId, messageId, Date.now(), id);
  },
  remove(guildId, id) {
    return get().prepare('DELETE FROM ticket_panels WHERE guild_id = ? AND id = ?').run(guildId, id).changes;
  },
};

const categories = {
  listByPanel(panelId) {
    return get().prepare('SELECT * FROM ticket_categories WHERE panel_id = ? ORDER BY position, id').all(panelId).map(mapCategory);
  },
  listByGuild(guildId) {
    return get().prepare('SELECT * FROM ticket_categories WHERE guild_id = ? ORDER BY panel_id, position, id').all(guildId).map(mapCategory);
  },
  find(id) {
    return mapCategory(get().prepare('SELECT * FROM ticket_categories WHERE id = ?').get(id));
  },
  create(guildId, panelId, d) {
    const info = get().prepare(`INSERT INTO ticket_categories (guild_id, panel_id, name, description, emoji, button_style, parent_id,
      support_roles, welcome, questions, naming, position, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(guildId, panelId, d.name, d.description || null, d.emoji || null, d.button_style, d.parent_id || null,
        json(d.support_roles), json(d.welcome), json(d.questions), d.naming, d.position || 0, Date.now());
    return this.find(info.lastInsertRowid);
  },
  update(id, d) {
    get().prepare(`UPDATE ticket_categories SET name=?, description=?, emoji=?, button_style=?, parent_id=?, support_roles=?,
      welcome=?, questions=?, naming=?, position=? WHERE id=?`)
      .run(d.name, d.description || null, d.emoji || null, d.button_style, d.parent_id || null, json(d.support_roles),
        json(d.welcome), json(d.questions), d.naming, d.position || 0, id);
    return this.find(id);
  },
  remove(id) {
    return get().prepare('DELETE FROM ticket_categories WHERE id = ?').run(id).changes;
  },
};

const tickets = {
  create(d) {
    const db = get();
    return db.transaction(() => {
      const next = db.prepare('SELECT COALESCE(MAX(number), 0) + 1 AS n FROM tickets WHERE guild_id = ?').get(d.guild_id).n;
      const info = db.prepare(`INSERT INTO tickets (guild_id, number, channel_id, category_id, category_name, panel_id, opener_id, opener_tag,
        status, opened_at, answers, members, kind) VALUES (?,?,?,?,?,?,?,?, 'open', ?, ?, '[]', ?)`)
        .run(d.guild_id, next, d.channel_id || null, d.category_id ?? null, d.category_name, d.panel_id ?? null, d.opener_id, d.opener_tag, Date.now(), json(d.answers || []), d.kind || 'ticket');
      return tickets.find(info.lastInsertRowid);
    })();
  },
  find(id) {
    return mapTicket(get().prepare('SELECT * FROM tickets WHERE id = ?').get(id));
  },
  findByChannel(channelId) {
    return mapTicket(get().prepare('SELECT * FROM tickets WHERE channel_id = ?').get(channelId));
  },
  setChannel(id, channelId) {
    get().prepare('UPDATE tickets SET channel_id = ? WHERE id = ?').run(channelId, id);
  },
  remove(id) {
    get().prepare('DELETE FROM tickets WHERE id = ?').run(id);
  },
  countOpenByUser(guildId, userId) {
    return get().prepare("SELECT COUNT(*) AS c FROM tickets WHERE guild_id = ? AND opener_id = ? AND status = 'open' AND kind != 'store'").get(guildId, userId).c;
  },
  setControl(id, messageId) {
    get().prepare('UPDATE tickets SET control_message_id = ? WHERE id = ?').run(messageId, id);
  },
  setCategory(id, categoryId, categoryName) {
    get().prepare('UPDATE tickets SET category_id = ?, category_name = ? WHERE id = ?').run(categoryId, categoryName, id);
  },
  staffCalled(id, at = Date.now()) {
    get().prepare('UPDATE tickets SET staff_called_at = ? WHERE id = ?').run(at, id);
  },
  claim(id, userId) {
    get().prepare('UPDATE tickets SET claimed_by = ? WHERE id = ?').run(userId, id);
  },
  setMembers(id, members) {
    get().prepare('UPDATE tickets SET members = ? WHERE id = ?').run(json(members), id);
  },
  close(id, { closedBy, reason, transcriptFile, messageCount }) {
    get().prepare(`UPDATE tickets SET status='closed', closed_at=?, closed_by=?, close_reason=?, transcript_file=?, message_count=? WHERE id=?`)
      .run(Date.now(), closedBy, reason || null, transcriptFile || null, messageCount || 0, id);
  },
  rate(id, rating, comment) {
    get().prepare('UPDATE tickets SET rating = ?, rating_comment = COALESCE(?, rating_comment) WHERE id = ?').run(rating, comment || null, id);
  },
  list(guildId, { status, userId, search, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (status) where.push('status = @status');
    if (userId) where.push('opener_id = @userId');
    if (search) where.push("(opener_tag LIKE @search OR category_name LIKE @search OR CAST(number AS TEXT) = @raw OR close_reason LIKE @search)");
    const params = { guildId, status, userId, search: `%${search || ''}%`, raw: search || '', limit, offset };
    const rows = get().prepare(`SELECT * FROM tickets WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params).map(mapTicket);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM tickets WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  openForGuild(guildId) {
    return get().prepare("SELECT * FROM tickets WHERE guild_id = ? AND status = 'open'").all(guildId).map(mapTicket);
  },
  stats(guildId) {
    const db = get();
    const base = db.prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open,
      SUM(CASE WHEN status='closed' THEN 1 ELSE 0 END) AS closed,
      AVG(rating) AS avgRating, COUNT(rating) AS ratings,
      AVG(CASE WHEN closed_at IS NOT NULL THEN closed_at - opened_at END) AS avgDuration
      FROM tickets WHERE guild_id = ?`).get(guildId);
    const byCategory = db.prepare('SELECT category_name AS name, COUNT(*) AS count FROM tickets WHERE guild_id = ? GROUP BY category_name ORDER BY count DESC LIMIT 10').all(guildId);
    return { ...base, byCategory };
  },
  countAll() {
    return get().prepare('SELECT COUNT(*) AS c FROM tickets').get().c;
  },
};

module.exports = { panels, categories, tickets };
