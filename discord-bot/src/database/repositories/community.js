'use strict';

const { get } = require('../index');

const json = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };

const mapCmd = (r) => r && ({
  ...r, aliases: json(r.aliases, []), response: json(r.response, {}), allowed_roles: json(r.allowed_roles, []), allowed_channels: json(r.allowed_channels, []),
  delete_trigger: !!r.delete_trigger, reply: !!r.reply, enabled: !!r.enabled,
});

const customCommands = {
  list(guildId) {
    return get().prepare('SELECT * FROM custom_commands WHERE guild_id = ? ORDER BY name').all(guildId).map(mapCmd);
  },
  find(guildId, id) {
    return mapCmd(get().prepare('SELECT * FROM custom_commands WHERE guild_id = ? AND id = ?').get(guildId, id));
  },
  count(guildId) {
    return get().prepare('SELECT COUNT(*) AS c FROM custom_commands WHERE guild_id = ?').get(guildId).c;
  },
  save(guildId, d, userId) {
    const now = Date.now();
    const row = {
      g: guildId, name: d.name, aliases: JSON.stringify(d.aliases), trigger: d.trigger, response: JSON.stringify(d.response),
      roles: JSON.stringify(d.allowed_roles), channels: JSON.stringify(d.allowed_channels), del: d.delete_trigger ? 1 : 0, reply: d.reply ? 1 : 0, enabled: d.enabled ? 1 : 0, now, by: userId,
    };
    if (d.id) {
      get().prepare(`UPDATE custom_commands SET name=@name, aliases=@aliases, trigger=@trigger, response=@response, allowed_roles=@roles, allowed_channels=@channels,
        delete_trigger=@del, reply=@reply, enabled=@enabled, updated_at=@now WHERE guild_id=@g AND id=@id`).run({ ...row, id: d.id });
      return customCommands.find(guildId, d.id);
    }
    const id = get().prepare(`INSERT INTO custom_commands (guild_id, name, aliases, trigger, response, allowed_roles, allowed_channels, delete_trigger, reply, enabled, created_by, created_at, updated_at)
      VALUES (@g, @name, @aliases, @trigger, @response, @roles, @channels, @del, @reply, @enabled, @by, @now, @now)`).run(row).lastInsertRowid;
    return customCommands.find(guildId, id);
  },
  remove(guildId, id) {
    return get().prepare('DELETE FROM custom_commands WHERE guild_id = ? AND id = ?').run(guildId, id).changes;
  },
  used(id) {
    get().prepare('UPDATE custom_commands SET uses = uses + 1 WHERE id = ?').run(id);
  },
};

const mapFeed = (r) => r && ({ ...r, enabled: !!r.enabled, live: !!r.live });
const feeds = {
  list(guildId) { return get().prepare('SELECT * FROM feeds WHERE guild_id = ? ORDER BY id').all(guildId).map(mapFeed); },
  all() { return get().prepare('SELECT * FROM feeds WHERE enabled = 1').all().map(mapFeed); },
  find(guildId, id) { return mapFeed(get().prepare('SELECT * FROM feeds WHERE guild_id = ? AND id = ?').get(guildId, id)); },
  count(guildId) { return get().prepare('SELECT COUNT(*) AS c FROM feeds WHERE guild_id = ?').get(guildId).c; },
  save(guildId, d) {
    const row = { g: guildId, platform: d.platform, target: d.target, name: d.name || null, channel: d.channel_id, role: d.mention_role || null, message: d.message || '', enabled: d.enabled ? 1 : 0 };
    if (d.id) {
      get().prepare('UPDATE feeds SET platform=@platform, target=@target, name=@name, channel_id=@channel, mention_role=@role, message=@message, enabled=@enabled WHERE guild_id=@g AND id=@id').run({ ...row, id: d.id });
      return feeds.find(guildId, d.id);
    }
    const id = get().prepare(`INSERT INTO feeds (guild_id, platform, target, name, channel_id, mention_role, message, enabled, last_item, created_at)
      VALUES (@g, @platform, @target, @name, @channel, @role, @message, @enabled, @last, @now)`).run({ ...row, last: d.last_item || null, now: Date.now() }).lastInsertRowid;
    return feeds.find(guildId, id);
  },
  remove(guildId, id) { return get().prepare('DELETE FROM feeds WHERE guild_id = ? AND id = ?').run(guildId, id).changes; },
  checked(id, { last_item, live, error = null, name }) {
    get().prepare(`UPDATE feeds SET last_check_at = ?, last_error = ?, last_item = COALESCE(?, last_item), live = COALESCE(?, live), name = COALESCE(?, name) WHERE id = ?`)
      .run(Date.now(), error, last_item ?? null, live === undefined ? null : (live ? 1 : 0), name ?? null, id);
  },
};

const starboard = {
  find(guildId, messageId) { return get().prepare('SELECT * FROM starboard_posts WHERE guild_id = ? AND message_id = ?').get(guildId, messageId) || null; },
  save(guildId, messageId, channelId, starMessageId, count) {
    get().prepare(`INSERT INTO starboard_posts (guild_id, message_id, channel_id, star_message_id, count) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(guild_id, message_id) DO UPDATE SET star_message_id = excluded.star_message_id, count = excluded.count`).run(guildId, messageId, channelId, starMessageId, count);
  },
  top(guildId, limit = 10) { return get().prepare('SELECT * FROM starboard_posts WHERE guild_id = ? AND star_message_id IS NOT NULL ORDER BY count DESC LIMIT ?').all(guildId, limit); },
};

const birthdays = {
  set(guildId, userId, month, day, year = null) {
    get().prepare(`INSERT INTO birthdays (guild_id, user_id, month, day, year) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET month = excluded.month, day = excluded.day, year = excluded.year`).run(guildId, userId, month, day, year);
  },
  remove(guildId, userId) { return get().prepare('DELETE FROM birthdays WHERE guild_id = ? AND user_id = ?').run(guildId, userId).changes; },
  find(guildId, userId) { return get().prepare('SELECT * FROM birthdays WHERE guild_id = ? AND user_id = ?').get(guildId, userId) || null; },
  list(guildId) { return get().prepare('SELECT * FROM birthdays WHERE guild_id = ? ORDER BY month, day').all(guildId); },
  on(guildId, month, day) { return get().prepare('SELECT * FROM birthdays WHERE guild_id = ? AND month = ? AND day = ?').all(guildId, month, day); },
  announced(guildId, userId, year, roleUntil) { get().prepare('UPDATE birthdays SET announced_year = ?, role_until = ? WHERE guild_id = ? AND user_id = ?').run(year, roleUntil, guildId, userId); },
  expiredRoles(now) { return get().prepare('SELECT * FROM birthdays WHERE role_until IS NOT NULL AND role_until <= ?').all(now); },
  clearRole(guildId, userId) { get().prepare('UPDATE birthdays SET role_until = NULL WHERE guild_id = ? AND user_id = ?').run(guildId, userId); },
};

const reminders = {
  create(r) {
    return get().prepare('INSERT INTO reminders (guild_id, channel_id, user_id, text, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(r.guild_id, r.channel_id, r.user_id, r.text, r.due_at, Date.now()).lastInsertRowid;
  },
  ofUser(guildId, userId) { return get().prepare('SELECT * FROM reminders WHERE guild_id = ? AND user_id = ? ORDER BY due_at').all(guildId, userId); },
  countOfUser(userId) { return get().prepare('SELECT COUNT(*) AS c FROM reminders WHERE user_id = ?').get(userId).c; },
  due(now) { return get().prepare('SELECT * FROM reminders WHERE due_at <= ? ORDER BY due_at LIMIT 50').all(now); },
  remove(id, userId = null) {
    return userId ? get().prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(id, userId).changes : get().prepare('DELETE FROM reminders WHERE id = ?').run(id).changes;
  },
};

const economy = {
  get(guildId, userId) {
    return get().prepare('SELECT * FROM economy WHERE guild_id = ? AND user_id = ?').get(guildId, userId) || { guild_id: guildId, user_id: userId, balance: 0, last_daily: 0, last_work: 0 };
  },
  /** Soma (ou tira) do saldo. Com `min`, só tira se o saldo ficar >= min. Devolve o saldo novo ou null. */
  add(guildId, userId, amount, { field = null, at = 0, min = null } = {}) {
    const db = get();
    return db.transaction(() => {
      const cur = economy.get(guildId, userId);
      const next = cur.balance + amount;
      if (min !== null && next < min) return null;
      db.prepare(`INSERT INTO economy (guild_id, user_id, balance, last_daily, last_work) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(guild_id, user_id) DO UPDATE SET balance = excluded.balance, last_daily = excluded.last_daily, last_work = excluded.last_work`)
        .run(guildId, userId, Math.max(0, next), field === 'daily' ? at : cur.last_daily, field === 'work' ? at : cur.last_work);
      return Math.max(0, next);
    })();
  },
  transfer(guildId, from, to, amount) {
    const db = get();
    return db.transaction(() => {
      if (economy.add(guildId, from, -amount, { min: 0 }) === null) return false;
      economy.add(guildId, to, amount);
      return true;
    })();
  },
  top(guildId, limit = 10, offset = 0) {
    const rows = get().prepare('SELECT * FROM economy WHERE guild_id = ? AND balance > 0 ORDER BY balance DESC LIMIT ? OFFSET ?').all(guildId, limit, offset);
    const total = get().prepare('SELECT COUNT(*) AS c FROM economy WHERE guild_id = ? AND balance > 0').get(guildId).c;
    return { rows, total };
  },
  set(guildId, userId, balance) { economy.add(guildId, userId, balance - economy.get(guildId, userId).balance); },
  reset(guildId) { return get().prepare('DELETE FROM economy WHERE guild_id = ?').run(guildId).changes; },
};

const backups = {
  create(guildId, name, data, userTag) {
    const text = JSON.stringify(data);
    return get().prepare('INSERT INTO backups (guild_id, name, data, size, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(guildId, name, text, Buffer.byteLength(text), userTag, Date.now()).lastInsertRowid;
  },
  list(guildId) { return get().prepare('SELECT id, guild_id, name, size, created_by, created_at FROM backups WHERE guild_id = ? ORDER BY id DESC').all(guildId); },
  find(guildId, id) {
    const r = get().prepare('SELECT * FROM backups WHERE guild_id = ? AND id = ?').get(guildId, id);
    return r ? { ...r, data: json(r.data, null) } : null;
  },
  count(guildId) { return get().prepare('SELECT COUNT(*) AS c FROM backups WHERE guild_id = ?').get(guildId).c; },
  remove(guildId, id) { return get().prepare('DELETE FROM backups WHERE guild_id = ? AND id = ?').run(guildId, id).changes; },
};

module.exports = { customCommands, feeds, starboard, birthdays, reminders, economy, backups };
