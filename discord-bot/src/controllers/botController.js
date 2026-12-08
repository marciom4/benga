'use strict';

const config = require('../config');
const stats = require('../services/statsService');
const ticketsRepo = require('../database/repositories/tickets');
const usersRepo = require('../database/repositories/users');
const { PermissionFlagsBits } = require('discord.js');
const { commands } = require('../handlers/commandHandler');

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
  const client = req.app.get('client');
  const mine = new Map((req.session.guilds || []).map((g) => [g.id, g]));
  const list = [...client.guilds.cache.values()];
  const rows = await Promise.all(list.map(async (g) => {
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
      youCanManage: !!own && (own.owner || (BigInt(own.permissions || 0) & MANAGE) !== 0n),
    };
  }));
  rows.sort((a, b) => b.memberCount - a.memberCount);
  res.json({ guilds: rows, total: rows.length, members: rows.reduce((n, g) => n + (g.memberCount || 0), 0) });
}

module.exports = { status, publicStats, botStatus, allGuilds };
