'use strict';

const { get } = require('../index');

/** Chave do produto: sem acento, minúsculas e espaços simples ("Maconha " = "maconha"). */
const keyOf = (name) => String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const chest = {
  keyOf,
  items(guildId, { includeEmpty = false } = {}) {
    return get().prepare(`SELECT name, name_key, quantity, updated_at FROM chest_items WHERE guild_id = ? ${includeEmpty ? '' : 'AND quantity != 0'} ORDER BY name COLLATE NOCASE`).all(guildId);
  },
  item(guildId, name) {
    return get().prepare('SELECT * FROM chest_items WHERE guild_id = ? AND name_key = ?').get(guildId, keyOf(name)) || null;
  },
  /**
   * Muda o estoque e registra a movimentação numa transação só.
   * delta > 0 coloca, delta < 0 retira. Com allowNegative = false, retirar mais do que tem falha.
   * Devolve { ok, balance, name, move } ou { ok: false, balance, name }.
   */
  move(guildId, { name, delta, type, userId = null, userTag = null, note = null, saleId = null, allowNegative = false, set = false }) {
    const db = get();
    return db.transaction(() => {
      const key = keyOf(name);
      const cur = db.prepare('SELECT * FROM chest_items WHERE guild_id = ? AND name_key = ?').get(guildId, key);
      const display = cur?.name || String(name).trim().replace(/\s+/g, ' ');
      const before = cur?.quantity || 0;
      const balance = set ? delta : before + delta;
      if (!allowNegative && balance < 0) return { ok: false, balance: before, name: display };
      const now = Date.now();
      db.prepare(`INSERT INTO chest_items (guild_id, name_key, name, quantity, updated_at) VALUES (?,?,?,?,?)
        ON CONFLICT(guild_id, name_key) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at`).run(guildId, key, display, balance, now);
      const qty = set ? balance - before : delta;
      const info = db.prepare(`INSERT INTO chest_moves (guild_id, user_id, user_tag, type, item, quantity, balance, note, sale_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(guildId, userId, userTag, type, display, qty, balance, note, saleId, now);
      return { ok: true, balance, name: display, before, move: { id: Number(info.lastInsertRowid), quantity: qty } };
    })();
  },
  rename(guildId, oldName, newName) {
    const db = get();
    return db.transaction(() => {
      const cur = chest.item(guildId, oldName);
      if (!cur) return false;
      const target = chest.item(guildId, newName);
      if (target && target.name_key !== cur.name_key) {
        db.prepare('UPDATE chest_items SET quantity = quantity + ?, updated_at = ? WHERE guild_id = ? AND name_key = ?').run(cur.quantity, Date.now(), guildId, target.name_key);
        db.prepare('DELETE FROM chest_items WHERE guild_id = ? AND name_key = ?').run(guildId, cur.name_key);
      } else {
        db.prepare('UPDATE chest_items SET name = ?, name_key = ?, updated_at = ? WHERE guild_id = ? AND name_key = ?').run(newName.trim(), keyOf(newName), Date.now(), guildId, cur.name_key);
      }
      return true;
    })();
  },
  remove(guildId, name) {
    return get().prepare('DELETE FROM chest_items WHERE guild_id = ? AND name_key = ?').run(guildId, keyOf(name)).changes > 0;
  },
  moves(guildId, { type, userId, search, since, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (type) where.push('type = @type');
    if (userId) where.push('user_id = @userId');
    if (search) where.push('(item LIKE @like OR user_tag LIKE @like OR user_id = @raw OR note LIKE @like)');
    if (since) where.push('created_at >= @since');
    const params = { guildId, type, userId, since, like: `%${search || ''}%`, raw: search || '', limit, offset };
    const w = where.join(' AND ');
    return {
      rows: get().prepare(`SELECT * FROM chest_moves WHERE ${w} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params),
      total: get().prepare(`SELECT COUNT(*) AS c FROM chest_moves WHERE ${w}`).get(params).c,
    };
  },
  /** Quem mais colocou e tirou no período. */
  byMember(guildId, since = 0) {
    return get().prepare(`SELECT user_id, MAX(user_tag) AS user_tag,
        SUM(CASE WHEN type = 'in' THEN quantity ELSE 0 END) AS put, SUM(CASE WHEN type = 'out' THEN -quantity ELSE 0 END) AS took,
        COUNT(*) AS moves
      FROM chest_moves WHERE guild_id = ? AND created_at >= ? AND type IN ('in','out') AND user_id IS NOT NULL
      GROUP BY user_id ORDER BY moves DESC LIMIT 100`).all(guildId, since);
  },
};

module.exports = chest;
