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
    form: 'forms',
    suggestion: 'suggestions',
    moderation: 'moderation',
    log: 'logs',
    audit: 'audit',
    settings: 'settings',
    member: 'overview',
    message: 'messages',
    scheduled: 'messages',
    auto: 'messages',
    ai: 'ai',
    protection: 'protection',
    level: 'levels',
    giveaway: 'giveaways',
    backup: 'backups',
    announcement: 'announcements',
    temprole: 'roles',
  }[prefix] || null;
}

const OVERVIEW_EVENTS = new Set(['ticket:opened', 'ticket:closed', 'registration:new', 'form:new', 'suggestion:new', 'moderation:new', 'member:join', 'member:leave']);

function setupSocket(httpServer, sessionMiddleware, client, bridge = null) {
  const allowedOrigin = new URL(config.web.baseUrl).origin;
  // Where status and access checks come from: the local bot, or the remote bot through the bridge.
  const source = bridge
    ? { status: () => bridge.status(), access: (guildId, userId) => bridge.access(guildId, userId) }
    : { status: () => botStatus(client), access: (guildId, userId) => getAccess(client, guildId, userId) };
  const io = new Server(httpServer, {
    serveClient: true,
    maxHttpBufferSize: bridge ? 16 * 1024 * 1024 : 1e6, // bridge responses may carry transcripts
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      callback(null, !origin || origin === allowedOrigin);
    },
  });

  io.engine.use(sessionMiddleware);
  if (bridge) bridge.attach(io);
  io.use((socket, next) => {
    const { user, admin, client: account } = socket.request.session || {};
    if (!user && !admin && !account) return next(new Error('unauthorized'));
    socket.data.userId = user ? user.id : admin ? 'admin' : `client:${account.id}`;
    return next();
  });

  io.on('connection', (socket) => {
    socket.join('global');
    socket.emit('bot:status', source.status());

    socket.on('guild:join', async (guildId, ack = () => null) => {
      try {
        if (typeof guildId !== 'string' || !/^\d{15,25}$/.test(guildId)) return ack({ ok: false });
        for (const room of socket.rooms) if (room.startsWith('guild:')) socket.leave(room);
        const access = await source.access(guildId, socket.data.userId);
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

  const pushStatus = () => io.to('global').emit('bot:status', source.status());
  bus.on('bot:status', pushStatus);
  bus.on('bot:guilds', pushStatus);
  bus.on('bot:ready', pushStatus);
  setInterval(pushStatus, 10_000).unref();

  return io;
}

module.exports = { setupSocket, moduleForEvent };
