'use strict';

const { get } = require('../index');

const PAID = "status IN ('paid','delivered')";

const store = {
  create(d) {
    const info = get().prepare(`INSERT INTO store_orders (guild_id, user_id, user_tag, product, quantity, unit_price, total, status, created_at)
      VALUES (@guild_id, @user_id, @user_tag, @product, @quantity, @unit_price, @total, 'pending', @created_at)`).run({ ...d, created_at: Date.now() });
    return store.find(info.lastInsertRowid);
  },
  find(id) {
    return get().prepare('SELECT * FROM store_orders WHERE id = ?').get(id) || null;
  },
  findByTicket(ticketId) {
    return get().prepare('SELECT * FROM store_orders WHERE ticket_id = ? ORDER BY id DESC LIMIT 1').get(ticketId) || null;
  },
  setTicket(id, ticketId, channelId) {
    get().prepare('UPDATE store_orders SET ticket_id = ?, channel_id = ? WHERE id = ?').run(ticketId, channelId, id);
  },
  setMessage(id, messageId) {
    get().prepare('UPDATE store_orders SET message_id = ? WHERE id = ?').run(messageId, id);
  },
  setProof(id, url, note) {
    get().prepare('UPDATE store_orders SET proof_url = ?, note = COALESCE(?, note) WHERE id = ?').run(url, note || null, id);
  },
  setPix(id, { paymentId, expiresAt, email }) {
    get().prepare("UPDATE store_orders SET mp_payment_id = ?, mp_expires_at = ?, payer_email = COALESCE(?, payer_email), mp_status = 'pending' WHERE id = ?").run(paymentId, expiresAt, email || null, id);
  },
  setMpStatus(id, status) {
    get().prepare('UPDATE store_orders SET mp_status = ? WHERE id = ?').run(status, id);
  },
  /** Pedidos com Pix automático ainda esperando pagamento (inclui alguns minutos depois de vencer). */
  pendingPix(graceMs = 10 * 60_000) {
    return get().prepare("SELECT * FROM store_orders WHERE status = 'pending' AND mp_status = 'pending' AND mp_payment_id IS NOT NULL AND mp_expires_at > ?").all(Date.now() - graceMs);
  },
  expiredPix() {
    return get().prepare("SELECT * FROM store_orders WHERE status = 'pending' AND mp_status = 'pending' AND mp_expires_at <= ?").all(Date.now() - 10 * 60_000);
  },
  remove(id) {
    get().prepare('DELETE FROM store_orders WHERE id = ?').run(id);
  },
  /** Muda a situação. Devolve false se o pedido já estava nessa situação (ou cancelado). */
  setStatus(id, status, actor) {
    const col = { paid: 'paid_at', delivered: 'delivered_at', cancelled: 'cancelled_at' }[status];
    const r = get().prepare(`UPDATE store_orders SET status = @status, handled_by = @by, handled_tag = @tag, ${col} = @now
      ${status === 'delivered' ? ', paid_at = COALESCE(paid_at, @now)' : ''}
      WHERE id = @id AND status != @status AND status != 'cancelled'`).run({ id, status, by: actor?.id || null, tag: actor?.tag || null, now: Date.now() });
    return r.changes > 0;
  },
  openCount(guildId, userId) {
    return get().prepare(`SELECT COUNT(*) AS c FROM store_orders o JOIN tickets t ON t.id = o.ticket_id
      WHERE o.guild_id = ? AND o.user_id = ? AND t.status = 'open'`).get(guildId, userId).c;
  },
  where(guildId, f = {}) {
    const w = ['guild_id = @guildId'];
    const p = { guildId };
    if (f.status === 'paid') w.push(PAID);
    else if (f.status) { w.push('status = @status'); p.status = f.status; }
    if (f.search) { w.push('(user_tag LIKE @s OR user_id = @raw OR product LIKE @s OR CAST(id AS TEXT) = @raw)'); p.s = `%${f.search}%`; p.raw = f.search; }
    if (f.since) { w.push('created_at >= @since'); p.since = f.since; }
    if (f.until) { w.push('created_at < @until'); p.until = f.until; }
    return { w: w.join(' AND '), p };
  },
  list(guildId, f, { limit = 25, offset = 0 } = {}) {
    const { w, p } = store.where(guildId, f);
    return {
      rows: get().prepare(`SELECT * FROM store_orders WHERE ${w} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all({ ...p, limit, offset }),
      total: get().prepare(`SELECT COUNT(*) AS c FROM store_orders WHERE ${w}`).get(p).c,
    };
  },
  all(guildId, f) {
    const { w, p } = store.where(guildId, f);
    return get().prepare(`SELECT * FROM store_orders WHERE ${w} ORDER BY id DESC LIMIT 20000`).all(p);
  },
  summary(guildId, since = 0, until = Date.now() + 1) {
    const r = get().prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(total),0) AS revenue, COALESCE(SUM(quantity),0) AS items, COUNT(DISTINCT user_id) AS customers
      FROM store_orders WHERE guild_id = ? AND ${PAID} AND COALESCE(paid_at, created_at) >= ? AND COALESCE(paid_at, created_at) < ?`).get(guildId, since, until);
    const s = get().prepare(`SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled, COUNT(*) AS orders
      FROM store_orders WHERE guild_id = ? AND created_at >= ? AND created_at < ?`).get(guildId, since, until);
    r.pending = s.pending || 0;
    r.cancelled = s.cancelled || 0;
    r.orders = s.orders || 0;
    r.average = r.count ? r.revenue / r.count : 0;
    r.conversion = r.orders ? Math.round((r.count / r.orders) * 100) : 0;
    return r;
  },
  pendingNow(guildId) {
    return get().prepare("SELECT COUNT(*) AS c FROM store_orders WHERE guild_id = ? AND status = 'pending'").get(guildId).c;
  },
  paidSince(guildId, since) {
    return get().prepare(`SELECT COALESCE(paid_at, created_at) AS at, total, quantity FROM store_orders WHERE guild_id = ? AND ${PAID} AND COALESCE(paid_at, created_at) >= ?`).all(guildId, since);
  },
  byProduct(guildId, since = 0) {
    return get().prepare(`SELECT product, COUNT(*) AS count, SUM(quantity) AS items, SUM(total) AS revenue FROM store_orders
      WHERE guild_id = ? AND ${PAID} AND COALESCE(paid_at, created_at) >= ? GROUP BY product ORDER BY revenue DESC LIMIT 50`).all(guildId, since);
  },
  byCustomer(guildId, since = 0) {
    return get().prepare(`SELECT user_id, MAX(user_tag) AS user_tag, COUNT(*) AS count, SUM(total) AS revenue, MAX(COALESCE(paid_at, created_at)) AS last_at FROM store_orders
      WHERE guild_id = ? AND ${PAID} AND COALESCE(paid_at, created_at) >= ? GROUP BY user_id ORDER BY revenue DESC LIMIT 50`).all(guildId, since);
  },
  byStaff(guildId, since = 0) {
    return get().prepare(`SELECT handled_by AS user_id, MAX(handled_tag) AS user_tag, COUNT(*) AS count, SUM(total) AS revenue FROM store_orders
      WHERE guild_id = ? AND ${PAID} AND handled_by IS NOT NULL AND COALESCE(paid_at, created_at) >= ? GROUP BY handled_by ORDER BY count DESC LIMIT 50`).all(guildId, since);
  },
};

module.exports = store;
