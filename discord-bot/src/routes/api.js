'use strict';

const express = require('express');
const { asyncHandler: h } = require('../utils/httpError');
const { requireAuth, requireOwner } = require('../dashboard/middleware/auth');
const { csrfProtection } = require('../dashboard/middleware/csrf');
const { apiLimiter, clientLoginLimiter, fivemLimiter } = require('../dashboard/middleware/rateLimits');
const { clientLogin } = require('../controllers/clientAuthController');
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
  router.get('/public/sales-page', h((req, res) => res.json(require('../services/salesPage').publicContent())));
  router.get('/public/leaderboard/:guildId', h(require('../controllers/levelsController').publicLeaderboard));
  router.post('/client-auth/login', clientLoginLimiter, h((req, res) => clientLogin(req, res, (body) => require('./botSide').verifyClientLogin(body))));
  // Script da cidade (FiveM): autenticado pela chave no corpo do pedido.
  router.post('/fivem/:guildId/:action', fivemLimiter, h(require('../controllers/fivemController').publicApi));
  // Bots de atendimento: chat do site e WhatsApp/Instagram (públicos)
  require('./chat').mountChatPublic(router);
  // DRN Suporte (tickets) e DRN Assistente (públicos)
  require('./support').mountSupportPublic(router);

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
  require('./botSide').mountBotSide(router);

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
      session: req.session?.user ? { user: req.session.user, guilds: req.session.guilds || [], guildsFetchedAt: req.session.guildsFetchedAt }
        : req.session?.admin ? { admin: req.session.admin }
        : req.session?.client ? { client: req.session.client } : {},
    });
    const mm = bridge.mismatch();
    if (result.status === 404 && mm && !mm.panelOlder && /Rota não encontrada/.test(Buffer.from(result.body || []).toString('utf8'))) {
      return res.status(409).json({ error: `O bot na Discloud está numa versão antiga (${mm.bot}) e o painel na nova (${mm.panel}). Clique em Rebuild na Discloud: esta função só funciona com os dois atualizados.` });
    }
    res.status(result.status || 502);
    for (const [k, v] of Object.entries(result.headers || {})) res.set(k, v);
    res.send(Buffer.from(result.body || []));
  };

  router.get('/public/stats', h(async (req, res) => {
    if (!bridge.connected()) return res.json({ ...OFFLINE_STATUS, tickets: 0, brandName: config.brandName });
    return forward(req, res);
  }));
  // Sem o bot, a página de vendas mostra o texto padrão (o salvo fica no banco do bot).
  router.get('/public/sales-page', h(async (req, res) => {
    if (!bridge.connected()) return res.json(require('../services/salesPage').DEFAULT);
    return forward(req, res);
  }));
  router.get('/public/leaderboard/:guildId', h(async (req, res) => {
    if (!/^\d{15,25}$/.test(req.params.guildId)) return res.status(404).json({ error: 'Ranking não encontrado.' });
    if (!bridge.connected()) return res.status(503).json({ error: 'O bot está iniciando. Tente de novo em alguns segundos.' });
    return forward(req, res);
  }));
  // As contas de clientes ficam no banco do bot: a senha é conferida lá, a sessão é criada aqui.
  router.post('/client-auth/login', clientLoginLimiter, h((req, res) => clientLogin(req, res, async (body) => {
    if (!bridge.connected()) throw new HttpError(503, 'O sistema está iniciando. Tente de novo em alguns segundos.');
    const result = await bridge.request({ method: 'POST', url: '/client-auth/verify', body: { username: body?.username, password: body?.password }, ip: req.ip, session: {} });
    let data = {};
    try { data = JSON.parse(Buffer.from(result.body || []).toString('utf8') || '{}'); } catch { /* resposta inválida */ }
    if (result.status !== 200) throw new HttpError(result.status || 502, data.error || 'Não foi possível entrar agora.');
    return data.account;
  })));
  router.all(/^\/client-auth\//, (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  // Script da cidade (FiveM): repassado ao bot sem sessão; a chave vai no corpo e é conferida lá.
  router.post('/fivem/:guildId/:action', fivemLimiter, h(async (req, res) => {
    if (!/^\d{15,25}$/.test(req.params.guildId) || !/^[a-z]{1,20}$/.test(req.params.action)) return res.status(404).json({ error: 'Rota não encontrada.' });
    if (!bridge.connected()) return res.status(503).json({ error: 'O bot está iniciando. Tente de novo em alguns segundos.' });
    const result = await bridge.request({ method: 'POST', url: `/fivem/${req.params.guildId}/${req.params.action}`, body: req.body, ip: req.ip, session: {} });
    res.status(result.status || 502);
    for (const [k, v] of Object.entries(result.headers || {})) res.set(k, v);
    res.send(Buffer.from(result.body || []));
  }));
  router.all(/^\/fivem\//, (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  // Bots de atendimento (públicos): repassados ao bot sem sessão.
  const { cors } = require('./chat');
  const relay = async (req, res, payload) => {
    if (!bridge.connected()) return res.status(503).json({ error: 'O atendimento está iniciando. Tente de novo em alguns segundos.' });
    const result = await bridge.request({ ...payload, ip: req.ip, session: {} });
    res.status(result.status || 502);
    for (const [k, v] of Object.entries(result.headers || {})) if (!/^access-control-|^cross-origin-/i.test(k)) res.set(k, v);
    res.send(Buffer.from(result.body || []));
  };
  router.use('/chat', cors);
  const { chatLimiter } = require('../dashboard/middleware/rateLimits');
  router.get(/^\/chat\/[A-Za-z0-9_-]{8,40}\/(session|poll)$/, chatLimiter, h((req, res) => relay(req, res, { method: 'GET', url: req.originalUrl.replace(/^\/api/, '') })));
  router.post(/^\/chat\/[A-Za-z0-9_-]{8,40}\/message$/, chatLimiter, h((req, res) => relay(req, res, { method: 'POST', url: req.path, body: req.body })));
  router.get(/^\/hooks\/meta\/\d{1,9}$/, h((req, res) => relay(req, res, { method: 'GET', url: req.originalUrl.replace(/^\/api/, '') })));
  router.post(/^\/hooks\/meta\/\d{1,9}$/, h((req, res) => relay(req, res, { method: 'POST', url: `${req.path}/relay`, body: { raw: req.rawBody || '', signature: req.get('x-hub-signature-256') || '' } })));
  router.all(/^\/(chat|hooks)\//, (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  // DRN Suporte (tickets) e DRN Assistente: repassados ao bot sem sessão.
  const rl = require('express-rate-limit');
  const lim = (windowMs, limit) => rl({ windowMs, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Muitas tentativas. Espere um pouco e tente de novo.' } });
  const supCreate = lim(10 * 60_000, 6);
  const supRead = lim(60_000, 60);
  router.post('/support/tickets', supCreate, h((req, res) => relay(req, res, { method: 'POST', url: '/support/tickets', body: req.body })));
  router.get(/^\/support\/t\/[A-Za-z0-9_-]{20,40}$/, supRead, h((req, res) => relay(req, res, { method: 'GET', url: req.path })));
  router.post(/^\/support\/t\/[A-Za-z0-9_-]{20,40}\/(reply|close)$/, supRead, h((req, res) => relay(req, res, { method: 'POST', url: req.path, body: req.body })));
  router.all(/^\/support\//, (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  router.get('/public/assistant', h(async (req, res) => {
    if (!bridge.connected()) return res.json({ demoKey: null, buyUrl: '' });
    return relay(req, res, { method: 'GET', url: '/public/assistant' });
  }));

  router.use(requireAuth, csrfProtection);
  router.get('/me', h(auth.me));
  router.post('/auth/logout', h(auth.logout));
  router.get('/bot/status', h(async (req, res) => {
    if (!bridge.connected()) return res.json({ ...bridge.status(), tickets: 0, totals: {}, series: [] });
    const result = await bridge.request({ method: 'GET', url: '/bot/status', ip: req.ip, session: req.session?.user ? { user: req.session.user, guilds: req.session.guilds || [] } : req.session?.admin ? { admin: req.session.admin } : req.session?.client ? { client: req.session.client } : {} });
    let data = {};
    try { data = JSON.parse(Buffer.from(result.body || []).toString('utf8') || '{}'); } catch { /* resposta inválida */ }
    res.status(result.status || 502).json({ ...data, versionMismatch: bridge.mismatch() });
  }));
  router.post('/guilds/refresh', h(async (req, res) => {
    if (req.session.admin || req.session.client) return forward(req, res, { method: 'GET', url: '/guilds' });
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
  router.all(/^\/system\/(bots|clients|sales-page|biz)(\/.*)?$/, requireOwner, h(async (req, res) => {
    if (!bridge.connected()) throw new HttpError(503, 'O bot não está conectado ao painel no momento.');
    await forward(req, res);
    if (req.method !== 'GET' && res.statusCode < 300) {
      const type = req.path.startsWith('/system/clients') ? 'client_account' : req.path.endsWith('/remove') ? 'bot_removed' : req.path === '/system/bots' ? 'bot_added' : req.path.endsWith('/token') ? 'bot_token_changed' : null;
      if (type) require('../services/securityLog').securityEvent(type, req, { path: req.path });
    }
  }));
  router.use(h((req, res) => forward(req, res)));
  return router;
}

module.exports = { createApiRouter };
