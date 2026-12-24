'use strict';

/**
 * Bot side of the bridge (MODE=bot with PANEL_URL).
 *
 * The bot opens an outbound WebSocket to the remote panel (so it works on hosts that accept no
 * inbound connections) and serves the panel's API requests through an internal HTTP server bound
 * to 127.0.0.1. That server runs the same routes, guild access checks and controllers used when bot
 * and panel share a process. CSRF, sessions and login stay on the panel.
 */
const http = require('node:http');
const crypto = require('node:crypto');
const express = require('express');
const { io } = require('socket.io-client');
const config = require('../config');
const bus = require('../services/eventBus');
const { getAccess } = require('../services/accessService');
const { asyncHandler: h } = require('../utils/httpError');
const { requireAuth, requireOwner } = require('../dashboard/middleware/auth');
const { isOwner } = require('../services/ownerService');
const { loadGuild } = require('../dashboard/middleware/guildAccess');
const { errorHandler } = require('../dashboard/middleware/errorHandler');
const bot = require('../controllers/botController');
const guilds = require('../controllers/guildsController');
const guildRoutes = require('../routes/guild');
const logger = require('../utils/logger')('bridge');

// Response headers the panel may copy to the browser.
const PASS_HEADERS = ['content-type', 'content-disposition', 'content-security-policy', 'x-content-type-options', 'retry-after', 'ratelimit', 'ratelimit-policy'];

function createInternalApp(client, contexts, internalToken) {
  const app = express();
  app.set('client', client);
  app.disable('x-powered-by');
  app.disable('etag');

  // Only requests carrying this process' random token (i.e. coming from the bridge) are served.
  app.use((req, res, next) => {
    const id = req.get('x-bridge-request');
    const ctx = id && contexts.get(id);
    if (!ctx || req.get('x-bridge-token') !== internalToken) return res.status(403).json({ error: 'forbidden' });
    req.session = ctx.session;
    Object.defineProperty(req, 'ip', { value: ctx.ip || 'bridge', configurable: true });
    return next();
  });
  app.use(express.json({ limit: '300kb' }));

  const api = express.Router();
  api.get('/public/stats', h(bot.publicStats));
  api.get('/public/sales-page', h((req, res) => res.json(require('../services/salesPage').publicContent())));
  api.get('/public/leaderboard/:guildId', h(require('../controllers/levelsController').publicLeaderboard));
  api.post('/client-auth/verify', h(async (req, res) => {
    try {
      res.json({ account: await require('../routes/botSide').verifyClientLogin(req.body) });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.status ? err.message : 'Erro ao conferir o login.' });
    }
  }));
  // Contas conectadas: o painel faz o OAuth e pede aqui para ligar ou descobrir de quem é a conta.
  // Essas rotas não são repassadas de fora (o painel bloqueia /client-auth/*): só o painel chama.
  api.post('/client-auth/oauth/:op', h(async (req, res) => {
    const links = require('../services/oauthLinks');
    try {
      if (req.params.op === 'resolve') return res.json(links.resolve(req.body || {}));
      if (req.params.op === 'link') return res.json({ rows: links.link(req.body || {}) });
      return res.status(404).json({ error: 'Rota não encontrada.' });
    } catch (err) {
      return res.status(err.status || 500).json({ error: err.status ? err.message : 'Erro nas contas conectadas.' });
    }
  }));
  api.post('/fivem/:guildId/:action', h(require('../controllers/fivemController').publicApi));
  require('../routes/chat').mountChatPublic(api, { internal: true });
  require('../routes/support').mountSupportPublic(api);
  api.use(requireAuth);
  api.get('/bot/status', h(bot.status));
  api.get('/guilds', h(guilds.list));
  api.use('/guilds/:guildId', loadGuild(client), guildRoutes);
  api.get('/system/guilds', requireOwner, h(bot.allGuilds));
  api.post('/system/guilds/:guildId/leave', requireOwner, h(bot.leaveGuild));
  require('../routes/botSide').mountBotSide(api);
  api.use((req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  app.use(api);
  app.use(errorHandler);
  return app;
}

function startBotBridge(client) {
  const contexts = new Map();
  const internalToken = crypto.randomBytes(32).toString('hex');
  const internal = http.createServer(createInternalApp(client, contexts, internalToken));
  let port = 0;
  internal.listen(0, '127.0.0.1', () => { port = internal.address().port; });

  /** Runs one API request against the internal server and returns { status, headers, body }. */
  const dispatch = (request) => new Promise((resolve) => {
    const id = crypto.randomUUID();
    contexts.set(id, { session: request.session || {}, ip: request.ip });
    const body = request.body === undefined || request.method === 'GET' ? null : Buffer.from(JSON.stringify(request.body));
    const req = http.request({
      host: '127.0.0.1',
      port,
      method: request.method,
      path: request.url,
      headers: {
        'x-bridge-request': id,
        'x-bridge-token': internalToken,
        ...(body ? { 'content-type': 'application/json', 'content-length': body.length } : {}),
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        contexts.delete(id);
        const headers = {};
        for (const k of PASS_HEADERS) if (res.headers[k]) headers[k] = res.headers[k];
        resolve({ status: res.statusCode, headers, body: Buffer.concat(chunks) });
      });
    });
    req.on('error', (err) => {
      contexts.delete(id);
      resolve({ status: 502, headers: { 'content-type': 'application/json' }, body: Buffer.from(JSON.stringify({ error: `Falha no bot: ${err.message}` })) });
    });
    if (body) req.write(body);
    req.end();
  });

  const socket = io(`${config.bridge.panelUrl}/bridge`, {
    auth: { secret: config.bridge.secret },
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 2_000,
    reconnectionDelayMax: 30_000,
    timeout: 20_000,
  });

  let warned = false;
  socket.on('connect', () => {
    warned = false;
    logger.info(`Conectado ao painel remoto (${config.bridge.panelUrl}).`);
    socket.emit('status', bot.botStatus(client));
  });
  socket.on('disconnect', (reason) => logger.warn(`Desconectado do painel remoto: ${reason}. Tentando reconectar...`));
  socket.on('connect_error', (err) => {
    // The free panel host sleeps when idle; keep retrying quietly.
    if (!warned) logger.warn(`Painel remoto indisponível (${err.message}). O bot continua funcionando; nova tentativa em instantes.`);
    warned = true;
  });

  socket.on('http', async (request, ack) => {
    if (typeof ack !== 'function') return;
    try {
      if (!request || typeof request.url !== 'string' || !request.url.startsWith('/')) throw new Error('pedido inválido');
      ack(await dispatch(request));
    } catch (err) {
      ack({ status: 400, headers: { 'content-type': 'application/json' }, body: Buffer.from(JSON.stringify({ error: err.message })) });
    }
  });

  socket.on('owner', async ({ userId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    ack(/^\d{15,25}$/.test(userId) ? await isOwner(client, userId).catch(() => false) : false);
  });

  socket.on('access', async ({ guildId, userId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    try {
      const access = /^\d{15,25}$/.test(guildId) && /^(\d{15,25}|client:\d{1,10}|admin)$/.test(userId) ? await getAccess(client, guildId, userId) : null;
      ack(access ? { full: access.full, modules: access.modules } : null);
    } catch {
      ack(null);
    }
  });

  // Live events and bot status → panel.
  bus.on('realtime', (data) => { if (socket.connected) socket.emit('realtime', data); });
  const pushStatus = () => { if (socket.connected) socket.emit('status', bot.botStatus(client)); };
  bus.on('bot:status', pushStatus);
  bus.on('bot:guilds', pushStatus);
  bus.on('bot:ready', pushStatus);
  setInterval(pushStatus, 15_000).unref();

  return {
    close() {
      socket.close();
      internal.close();
    },
  };
}

module.exports = { startBotBridge, createInternalApp };
