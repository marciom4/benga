'use strict';

const { get } = require('../index');

const sales = {
  create(d) {
    const info = get().prepare(`INSERT INTO sales (guild_id, seller_id, seller_tag, buyer, item, quantity, unit_price, total, commission, note, from_chest, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(d.guild_id, d.seller_id, d.seller_tag, d.buyer || null, d.item, d.quantity, d.unit_price, d.total, d.commission, d.note || null, d.from_chest ? 1 : 0, Date.now());
    return sales.find(info.lastInsertRowid);
  },
  find(id) {
    return get().prepare('SELECT * FROM sales WHERE id = ?').get(id) || null;
  },
  setMessage(id, channelId, messageId) {
    get().prepare('UPDATE sales SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id);
  },
  cancel(id, by) {
    return get().prepare(`UPDATE sales SET status = 'cancelled', cancelled_by = ?, cancelled_at = ? WHERE id = ? AND status = 'done'`).run(by, Date.now(), id).changes;
  },
  where(guildId, { status, sellerId, item, search, since, until } = {}) {
    const where = ['guild_id = @guildId'];
    if (status) where.push('status = @status');
    if (sellerId) where.push('seller_id = @sellerId');
    if (item) where.push('item = @item');
    if (since) where.push('created_at >= @since');
    if (until) where.push('created_at < @until');
    if (search) where.push('(item LIKE @like OR buyer LIKE @like OR seller_tag LIKE @like OR seller_id = @raw OR note LIKE @like)');
    return { w: where.join(' AND '), params: { guildId, status, sellerId, item, since, until, like: `%${search || ''}%`, raw: search || '' } };
  },
  list(guildId, filters = {}, { limit = 25, offset = 0 } = {}) {
    const { w, params } = sales.where(guildId, filters);
    return {
      rows: get().prepare(`SELECT * FROM sales WHERE ${w} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all({ ...params, limit, offset }),
      total: get().prepare(`SELECT COUNT(*) AS c FROM sales WHERE ${w}`).get(params).c,
    };
  },
  all(guildId, filters = {}) {
    const { w, params } = sales.where(guildId, filters);
    return get().prepare(`SELECT * FROM sales WHERE ${w} ORDER BY id DESC LIMIT 20000`).all(params);
  },
  summary(guildId, since = 0, until = Date.now() + 1) {
    const r = get().prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(total),0) AS revenue, COALESCE(SUM(quantity),0) AS items, COALESCE(SUM(commission),0) AS commission,
        COUNT(DISTINCT seller_id) AS sellers, COUNT(DISTINCT buyer) AS buyers FROM sales WHERE guild_id = ? AND status = 'done' AND created_at >= ? AND created_at < ?`).get(guildId, since, until);
    r.cancelled = get().prepare(`SELECT COUNT(*) AS c FROM sales WHERE guild_id = ? AND status = 'cancelled' AND created_at >= ? AND created_at < ?`).get(guildId, since, until).c;
    r.average = r.count ? Math.round(r.revenue / r.count) : 0;
    return r;
  },
  /** Vendas por dia (data no fuso do servidor, calculada por quem chama a partir de created_at). */
  rowsSince(guildId, since) {
    return get().prepare(`SELECT created_at, total, quantity FROM sales WHERE guild_id = ? AND status = 'done' AND created_at >= ?`).all(guildId, since);
  },
  bySeller(guildId, since = 0) {
    return get().prepare(`SELECT seller_id, MAX(seller_tag) AS seller_tag, COUNT(*) AS count, SUM(quantity) AS items, SUM(total) AS revenue, SUM(commission) AS commission
      FROM sales WHERE guild_id = ? AND status = 'done' AND created_at >= ? GROUP BY seller_id ORDER BY revenue DESC, count DESC LIMIT 100`).all(guildId, since);
  },
  byProduct(guildId, since = 0) {
    return get().prepare(`SELECT item, COUNT(*) AS count, SUM(quantity) AS items, SUM(total) AS revenue
      FROM sales WHERE guild_id = ? AND status = 'done' AND created_at >= ? GROUP BY item ORDER BY revenue DESC, items DESC LIMIT 100`).all(guildId, since);
  },
  byBuyer(guildId, since = 0) {
    return get().prepare(`SELECT buyer, COUNT(*) AS count, SUM(quantity) AS items, SUM(total) AS revenue, MAX(created_at) AS last_at
      FROM sales WHERE guild_id = ? AND status = 'done' AND created_at >= ? AND buyer IS NOT NULL AND buyer != '' GROUP BY buyer COLLATE NOCASE ORDER BY revenue DESC LIMIT 100`).all(guildId, since);
  },
};

module.exports = sales;
