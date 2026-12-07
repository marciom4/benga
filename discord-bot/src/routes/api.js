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

function createApiRouter(client) {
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

  router.use((req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  return router;
}

module.exports = { createApiRouter };
