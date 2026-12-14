'use strict';

const crypto = require('crypto');
const { get } = require('../index');

const json = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
const mapResponse = (r) => r && ({ ...r, answers: json(r.answers, []) });

const responses = {
  create(d) {
    const info = get().prepare(`INSERT INTO whitelist_responses (guild_id, user_id, user_tag, game_id, answers, score, status, created_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(d.guild_id, d.user_id, d.user_tag, d.game_id || null, JSON.stringify(d.answers), d.score ?? null, d.status, Date.now());
    return responses.find(info.lastInsertRowid);
  },
  find(id) {
    return mapResponse(get().prepare('SELECT * FROM whitelist_responses WHERE id = ?').get(id));
  },
  latestForUser(guildId, userId) {
    return mapResponse(get().prepare('SELECT * FROM whitelist_responses WHERE guild_id = ? AND user_id = ? ORDER BY id DESC LIMIT 1').get(guildId, userId));
  },
  attempts(guildId, userId) {
    return get().prepare('SELECT COUNT(*) AS c FROM whitelist_responses WHERE guild_id = ? AND user_id = ?').get(guildId, userId).c;
  },
  /** Approved request that used this in-game ID, by someone else. */
  gameIdTaken(guildId, gameId, userId) {
    return get().prepare(`SELECT user_id FROM whitelist_responses WHERE guild_id = ? AND game_id = ? AND user_id != ? AND status = 'approved' LIMIT 1`).get(guildId, gameId, userId) || null;
  },
  setReviewMessage(id, channelId, messageId) {
    get().prepare('UPDATE whitelist_responses SET review_channel_id = ?, review_message_id = ? WHERE id = ?').run(channelId, messageId, id);
  },
  decide(id, { status, reviewerId, reviewerTag, reason }) {
    return get().prepare(`UPDATE whitelist_responses SET status = ?, reviewer_id = ?, reviewer_tag = ?, reason = ?, decided_at = ?
      WHERE id = ? AND status = 'pending'`).run(status, reviewerId, reviewerTag, reason || null, Date.now(), id).changes;
  },
  list(guildId, { status, search, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (status) where.push('status = @status');
    if (search) where.push('(user_tag LIKE @like OR user_id = @raw OR game_id = @raw)');
    const params = { guildId, status, like: `%${search || ''}%`, raw: search || '', limit, offset };
    const rows = get().prepare(`SELECT * FROM whitelist_responses WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT @limit OFFSET @offset`).all(params).map(mapResponse);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM whitelist_responses WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  counts(guildId) {
    return get().prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) AS approved,
      SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END) AS rejected
      FROM whitelist_responses WHERE guild_id = ?`).get(guildId);
  },
};

const servers = {
  find(guildId) { return get().prepare('SELECT * FROM fivem_servers WHERE guild_id = ?').get(guildId) || null; },
  byToken(token) { return get().prepare('SELECT * FROM fivem_servers WHERE token = ?').get(token) || null; },
  all() { return get().prepare('SELECT * FROM fivem_servers').all(); },
  /** Creates (or replaces) the secret key the city's script uses. */
  regenerate(guildId) {
    const token = `drn_${crypto.randomBytes(24).toString('base64url')}`;
    get().prepare(`INSERT INTO fivem_servers (guild_id, token, created_at) VALUES (?, ?, ?)
      ON CONFLICT(guild_id) DO UPDATE SET token = excluded.token`).run(guildId, token, Date.now());
    return servers.find(guildId);
  },
  heartbeat(guildId, { players, maxPlayers, hostname, version }) {
    get().prepare('UPDATE fivem_servers SET players = ?, max_players = ?, hostname = ?, resource_version = ?, last_seen = ? WHERE guild_id = ?')
      .run(players, maxPlayers, hostname || null, version || null, Date.now(), guildId);
  },
  remove(guildId) { get().prepare('DELETE FROM fivem_servers WHERE guild_id = ?').run(guildId); },
};

const links = {
  find(guildId, discordId) { return get().prepare('SELECT * FROM fivem_links WHERE guild_id = ? AND discord_id = ?').get(guildId, discordId) || null; },
  /** @returns {{ row: object, isNew: boolean, changed: boolean }} */
  upsert(guildId, discordId, gameId, name) {
    const now = Date.now();
    const old = links.find(guildId, discordId);
    if (!old) {
      get().prepare('INSERT INTO fivem_links (guild_id, discord_id, game_id, name, online, first_seen, last_seen) VALUES (?,?,?,?,1,?,?)').run(guildId, discordId, gameId, name, now, now);
    } else {
      get().prepare('UPDATE fivem_links SET game_id = ?, name = ?, online = 1, last_seen = ? WHERE guild_id = ? AND discord_id = ?').run(gameId, name, now, guildId, discordId);
    }
    return { row: links.find(guildId, discordId), isNew: !old, changed: !old || old.game_id !== gameId || old.name !== name };
  },
  /** Marks everyone not in the list as offline. */
  setOnline(guildId, discordIds) {
    const db = get();
    db.transaction(() => {
      db.prepare('UPDATE fivem_links SET online = 0 WHERE guild_id = ?').run(guildId);
      const st = db.prepare('UPDATE fivem_links SET online = 1, last_seen = ? WHERE guild_id = ? AND discord_id = ?');
      const now = Date.now();
      for (const id of discordIds) st.run(now, guildId, id);
    })();
  },
  allOffline(guildId) { get().prepare('UPDATE fivem_links SET online = 0 WHERE guild_id = ?').run(guildId); },
  list(guildId, { search, online, limit = 25, offset = 0 } = {}) {
    const where = ['guild_id = @guildId'];
    if (online) where.push('online = 1');
    if (search) where.push('(name LIKE @like OR discord_id = @raw OR game_id = @raw)');
    const params = { guildId, like: `%${search || ''}%`, raw: search || '', limit, offset };
    const rows = get().prepare(`SELECT * FROM fivem_links WHERE ${where.join(' AND ')} ORDER BY online DESC, last_seen DESC LIMIT @limit OFFSET @offset`).all(params);
    const total = get().prepare(`SELECT COUNT(*) AS c FROM fivem_links WHERE ${where.join(' AND ')}`).get(params).c;
    return { rows, total };
  },
  remove(guildId, discordId) { return get().prepare('DELETE FROM fivem_links WHERE guild_id = ? AND discord_id = ?').run(guildId, discordId).changes; },
};

const actions = {
  push(guildId, type, payload) {
    get().prepare('INSERT INTO fivem_actions (guild_id, type, payload, created_at) VALUES (?,?,?,?)').run(guildId, type, JSON.stringify(payload), Date.now());
  },
  pending(guildId, limit = 50) {
    return get().prepare('SELECT * FROM fivem_actions WHERE guild_id = ? AND done_at IS NULL ORDER BY id LIMIT ?').all(guildId, limit).map((r) => ({ id: r.id, type: r.type, ...json(r.payload, {}) }));
  },
  ack(guildId, ids) {
    const st = get().prepare('UPDATE fivem_actions SET done_at = ? WHERE guild_id = ? AND id = ? AND done_at IS NULL');
    const now = Date.now();
    let n = 0;
    for (const id of ids) n += st.run(now, guildId, id).changes;
    return n;
  },
  /** Removes actions done more than 7 days ago, and very old ones never picked up. */
  prune() {
    const now = Date.now();
    get().prepare('DELETE FROM fivem_actions WHERE (done_at IS NOT NULL AND done_at < ?) OR created_at < ?').run(now - 7 * 864e5, now - 30 * 864e5);
  },
};

module.exports = { responses, servers, links, actions };
