'use strict';

const version = require('../config/version');

const config = require('../config');
const stats = require('../services/statsService');
const ticketsRepo = require('../database/repositories/tickets');
const usersRepo = require('../database/repositories/users');
const { PermissionFlagsBits } = require('discord.js');
const { commands } = require('../handlers/commandHandler');
const { securityEvent } = require('../services/securityLog');
const { HttpError } = require('../utils/httpError');
const logger = require('../utils/logger')('bot');

function botStatus(client) {
  const ready = client.isReady();
  return {
    online: ready,
    ping: ready ? client.ws.ping : null,
    uptime: ready ? client.uptime : 0,
    guilds: ready ? client.guilds.cache.size : 0,
    users: ready ? client.guilds.cache.reduce((n, g) => n + (g.memberCount || 0), 0) : 0,
    commands: commands.size,
    tag: client.user?.tag || null,
    avatar: client.user?.displayAvatarURL({ size: 128 }) || null,
    memory: Math.round(process.memoryUsage().rss / 1024 / 1024),
    code: { schema: version.schema, build: version.build },
  };
}

function status(req, res) {
  const client = req.app.get('client');
  res.json({
    ...botStatus(client),
    tickets: ticketsRepo.tickets.countAll(),
    dashboardUsers: usersRepo.count(),
    totals: stats.totals(null),
    series: stats.series(null, 14, 'UTC'),
  });
}

/** Public, non-sensitive numbers for the landing page. */
function publicStats(req, res) {
  const s = botStatus(req.app.get('client'));
  res.json({ online: s.online, guilds: s.guilds, users: s.users, commands: s.commands, tickets: ticketsRepo.tickets.countAll(), brandName: config.brandName, avatar: s.avatar });
}

const MANAGE = BigInt(PermissionFlagsBits.ManageGuild) | BigInt(PermissionFlagsBits.Administrator);

/** Every server the bot is in (bot owners only), including those the viewer is not a member of. */
async function allGuilds(req, res) {
  const registry = require('../bot/registry');
  const clients = registry.all().length ? registry.all() : [req.app.get('client')];
  const mine = new Map((req.session.guilds || []).map((g) => [g.id, g]));
  const seen = new Set();
  const list = [];
  for (const c of clients) for (const g of c.guilds.cache.values()) if (!seen.has(g.id)) { seen.add(g.id); list.push(g); }
  const rows = await Promise.all(list.map(async (g) => {
    const client = g.client;
    const owner = client.users.cache.get(g.ownerId) || (list.length <= 100 ? await client.users.fetch(g.ownerId).catch(() => null) : null);
    const own = mine.get(g.id);
    return {
      id: g.id,
      name: g.name,
      icon: g.iconURL({ size: 128 }),
      memberCount: g.memberCount,
      ownerId: g.ownerId,
      ownerName: owner ? (owner.globalName || owner.username) : null,
      joinedAt: g.joinedTimestamp,
      createdAt: g.createdTimestamp,
      botAdmin: !!g.members.me?.permissions.has(PermissionFlagsBits.Administrator),
      youAreMember: !!own,
      youCanManage: !!req.session.admin || (!!own && (own.owner || (BigInt(own.permissions || 0) & MANAGE) !== 0n)),
      botId: client.botId || 'main',
      botName: client.user?.globalName || client.user?.username || null,
    };
  }));
  rows.sort((a, b) => b.memberCount - a.memberCount);
  res.json({ guilds: rows, total: rows.length, members: rows.reduce((n, g) => n + (g.memberCount || 0), 0) });
}

/** Makes the bot leave a server (bot owners only). The exact server name must be confirmed. */
async function leaveGuild(req, res) {
  const client = req.app.get('client');
  const guild = /^\d{15,25}$/.test(req.params.guildId) ? (require('../bot/registry').findGuild(req.params.guildId) || client.guilds.cache.get(req.params.guildId)) : null;
  if (!guild) throw new HttpError(404, 'O bot não está neste servidor.');
  if (String(req.body?.confirm || '').trim() !== guild.name.trim()) throw new HttpError(400, 'Digite o nome exato do servidor para confirmar.');
  const { id, name } = guild;
  await guild.leave();
  logger.info(`Saiu do servidor ${name} (${id}) a pedido de ${req.session.user?.username || req.actor?.tag}.`);
  securityEvent('bot_left_guild', req, { guildId: id, name });
  res.json({ ok: true, id, name });
}

module.exports = { status, publicStats, botStatus, allGuilds, leaveGuild };
