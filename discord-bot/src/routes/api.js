'use strict';

const express = require('express');
const { asyncHandler: h } = require('../utils/httpError');
const { requireAuth, requireOwner } = require('../dashboard/middleware/auth');
const { csrfProtection } = require('../dashboard/middleware/csrf');
const { apiLimiter } = require('../dashboard/middleware/rateLimits');
const { loadGuild } = require('../dashboard/middleware/guildAccess');
const auth = require('../controllers/authController');
const bot = require('../controllers/botController');
const guilds = require('../controllers/guildsController');
const logs = require('../controllers/logsController');
const guildRoutes = require('./guild');

function createApiRouter(client, bridge = null) {
  if (bridge) return createPanelRouter(bridge);
  const router = express.Router();
  router.use(apiLimiter);

  // Public
  router.get('/public/stats', h(bot.publicStats));

  // Authenticated
  router.use(requireAuth, csrfProtection);
  router.get('/me', h(auth.me));
  router.post('/auth/logout', h(auth.logout));
  router.get('/bot/status', h(bot.status));
  router.get('/guilds', h(guilds.list));
  router.post('/guilds/refresh', h(guilds.refresh));
  router.use('/guilds/:guildId', loadGuild(client), guildRoutes);

  // Bot owners
  router.get('/system/security', requireOwner, h(logs.securityList));
  router.get('/system/guilds', requireOwner, h(bot.allGuilds));
  router.post('/system/guilds/:guildId/leave', requireOwner, h(bot.leaveGuild));
  const bots = require('../controllers/botsController');
  router.get('/system/bots', requireOwner, h(bots.list));
  router.post('/system/bots', requireOwner, h(bots.add));
  router.put('/system/bots/:botId/token', requireOwner, h(bots.updateToken));
  router.post('/system/bots/:botId/toggle', requireOwner, h(bots.toggle));
  router.post('/system/bots/:botId/restart', requireOwner, h(bots.restart));
  router.post('/system/bots/:botId/remove', requireOwner, h(bots.remove));

  router.use((req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  return router;
}

/**
 * MODE=panel: login, session, CSRF and rate limits are handled here; every request that needs the
 * bot (data, actions, access checks) is forwarded to it through the bridge.
 */
function createPanelRouter(bridge) {
  const config = require('../config');
  const { OFFLINE_STATUS } = require('../bridge/panelBridge');
  const { accessToken, simplifyGuilds } = require('../controllers/authController');
  const oauth = require('../services/discordOAuth');
  const { HttpError } = require('../utils/httpError');
  const router = express.Router();
  router.use(apiLimiter);

  const forward = async (req, res, override = {}) => {
    const method = override.method || req.method;
    const result = await bridge.request({
      method,
      url: override.url || req.originalUrl.replace(/^\/api/, ''),
      body: method === 'GET' ? undefined : req.body,
      ip: req.ip,
      session: req.session?.user ? { user: req.session.user, guilds: req.session.guilds || [], guildsFetchedAt: req.session.guildsFetchedAt } : {},
    });
    res.status(result.status || 502);
    for (const [k, v] of Object.entries(result.headers || {})) res.set(k, v);
    res.send(Buffer.from(result.body || []));
  };

  router.get('/public/stats', h(async (req, res) => {
    if (!bridge.connected()) return res.json({ ...OFFLINE_STATUS, tickets: 0, brandName: config.brandName });
    return forward(req, res);
  }));

  router.use(requireAuth, csrfProtection);
  router.get('/me', h(auth.me));
  router.post('/auth/logout', h(auth.logout));
  router.get('/bot/status', h(async (req, res) => {
    if (!bridge.connected()) return res.json({ ...bridge.status(), tickets: 0, totals: {}, series: [] });
    return forward(req, res);
  }));
  router.post('/guilds/refresh', h(async (req, res) => {
    const token = await accessToken(req).catch(() => null);
    if (!token) throw new HttpError(401, 'Sessão expirada. Faça login novamente.');
    req.session.guilds = simplifyGuilds(await oauth.fetchGuilds(token));
    req.session.guildsFetchedAt = Date.now();
    return forward(req, res, { method: 'GET', url: '/guilds' });
  }));
  router.get('/system/security', requireOwner, h(logs.securityList));
  router.get('/system/guilds', requireOwner, h(async (req, res) => {
    if (!bridge.connected()) throw new HttpError(503, 'O bot não está conectado ao painel no momento.');
    return forward(req, res);
  }));
  router.post('/system/guilds/:guildId/leave', requireOwner, h(async (req, res) => {
    await forward(req, res);
    // The security log shown in the dashboard lives on the panel: record it here too.
    if (res.statusCode === 200) require('../services/securityLog').securityEvent('bot_left_guild', req, { guildId: req.params.guildId, name: req.body?.confirm });
  }));
  // Bots extras: só o dono. A ação acontece no bot; o registro de segurança fica aqui no painel.
  router.all(/^\/system\/bots(\/.*)?$/, requireOwner, h(async (req, res) => {
    if (!bridge.connected()) throw new HttpError(503, 'O bot não está conectado ao painel no momento.');
    await forward(req, res);
    if (req.method !== 'GET' && res.statusCode < 300) {
      const type = req.path.endsWith('/remove') ? 'bot_removed' : req.path === '/system/bots' ? 'bot_added' : req.path.endsWith('/token') ? 'bot_token_changed' : null;
      if (type) require('../services/securityLog').securityEvent(type, req, { path: req.path });
    }
  }));
  router.use(h((req, res) => forward(req, res)));
  return router;
}

module.exports = { createApiRouter };
