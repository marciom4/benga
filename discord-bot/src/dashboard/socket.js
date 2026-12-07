'use strict';

const { Server } = require('socket.io');
const config = require('../config');
const bus = require('../services/eventBus');
const { getAccess } = require('../services/accessService');
const { botStatus } = require('../controllers/botController');
const logger = require('../utils/logger')('socket');

/** Maps realtime events to the dashboard module that may receive them. */
function moduleForEvent(event) {
  const prefix = event.split(':')[0];
  return {
    ticket: 'tickets',
    registration: 'registration',
    suggestion: 'suggestions',
    moderation: 'moderation',
    log: 'logs',
    audit: 'audit',
    settings: 'settings',
    member: 'overview',
    message: 'messages',
    scheduled: 'messages',
    announcement: 'announcements',
    temprole: 'roles',
  }[prefix] || null;
}

const OVERVIEW_EVENTS = new Set(['ticket:opened', 'ticket:closed', 'registration:new', 'suggestion:new', 'moderation:new', 'member:join', 'member:leave']);

function setupSocket(httpServer, sessionMiddleware, client) {
  const allowedOrigin = new URL(config.web.baseUrl).origin;
  const io = new Server(httpServer, {
    serveClient: true,
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      callback(null, !origin || origin === allowedOrigin);
    },
  });

  io.engine.use(sessionMiddleware);
  io.use((socket, next) => {
    const user = socket.request.session?.user;
    if (!user) return next(new Error('unauthorized'));
    socket.data.userId = user.id;
    return next();
  });

  io.on('connection', (socket) => {
    socket.join('global');
    socket.emit('bot:status', botStatus(client));

    socket.on('guild:join', async (guildId, ack = () => null) => {
      try {
        if (typeof guildId !== 'string' || !/^\d{15,25}$/.test(guildId)) return ack({ ok: false });
        for (const room of socket.rooms) if (room.startsWith('guild:')) socket.leave(room);
        const access = await getAccess(client, guildId, socket.data.userId);
        if (!access) return ack({ ok: false, error: 'forbidden' });
        for (const module of access.modules) socket.join(`guild:${guildId}:${module}`);
        return ack({ ok: true });
      } catch (err) {
        logger.warn(`guild:join falhou: ${err.message}`);
        return ack({ ok: false });
      }
    });

    socket.on('guild:leave', () => {
      for (const room of socket.rooms) if (room.startsWith('guild:')) socket.leave(room);
    });
  });

  bus.on('realtime', ({ guildId, event, payload }) => {
    const module = moduleForEvent(event);
    if (module) io.to(`guild:${guildId}:${module}`).emit(event, payload);
    if (OVERVIEW_EVENTS.has(event)) io.to(`guild:${guildId}:overview`).emit('guild:activity', { event, payload });
  });

  const pushStatus = () => io.to('global').emit('bot:status', botStatus(client));
  bus.on('bot:status', pushStatus);
  bus.on('bot:guilds', pushStatus);
  bus.on('bot:ready', pushStatus);
  setInterval(pushStatus, 10_000).unref();

  return io;
}

module.exports = { setupSocket, moduleForEvent };
