'use strict';

const config = require('../config');
const stats = require('../services/statsService');
const ticketsRepo = require('../database/repositories/tickets');
const usersRepo = require('../database/repositories/users');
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

module.exports = { status, publicStats, botStatus };
