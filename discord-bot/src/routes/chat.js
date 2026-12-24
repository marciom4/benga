'use strict';

/**
 * Rotas dos bots de atendimento.
 *  - Públicas: chat do site (/chat/:key/...) e webhook da Meta (/hooks/meta/:id), sem login.
 *  - Do painel: dono (todos os bots) e cliente (só os bots dele).
 */
const { asyncHandler: h, HttpError } = require('../utils/httpError');
const { requireOwner, requireClient, isOwnerRequest } = require('../dashboard/middleware/auth');
const { chatLimiter } = require('../dashboard/middleware/rateLimits');

const svc = () => require('../services/chatbots');
const wrap = (fn) => h(async (req, res) => {
  try { return await fn(req, res); } catch (err) {
    if (err instanceof svc().ChatbotError) throw new HttpError(err.status, err.message);
    throw err;
  }
});

/** O chat do site roda dentro do site do cliente: precisa aceitar pedidos de qualquer origem (sem cookies). */
function cors(req, res, next) {
  res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', 'Cross-Origin-Resource-Policy': 'cross-origin' });
  if (req.method === 'OPTIONS') return res.status(204).end();
  return next();
}

/** Rotas públicas, montadas antes do login (no painel junto com o bot, e no servidor interno do bot). */
function mountChatPublic(router, { internal = false } = {}) {
  router.use('/chat', cors);
  router.get('/chat/:key/session', chatLimiter, wrap((req, res) => res.json(svc().siteSession(req.params.key, req.query.visitor))));
  router.post('/chat/:key/message', chatLimiter, wrap(async (req, res) => res.json(await svc().siteMessage(req.params.key, req.body || {}))));
  router.get('/chat/:key/poll', chatLimiter, wrap((req, res) => res.json(svc().sitePoll(req.params.key, req.query.visitor, req.query.after))));

  router.get('/hooks/meta/:id', wrap((req, res) => res.type('text/plain').send(svc().verifyWebhook(req.params.id, req.query))));
  if (internal) {
    // Vindo do painel pela ponte: o corpo original e a assinatura chegam dentro do JSON.
    router.post('/hooks/meta/:id/relay', wrap(async (req, res) => res.json(await svc().handleWebhook(req.params.id, req.body?.raw, req.body?.signature))));
  } else {
    router.post('/hooks/meta/:id', wrap(async (req, res) => res.json(await svc().handleWebhook(req.params.id, req.rawBody, req.get('x-hub-signature-256')))));
  }
}

/** Rotas do painel (precisam de login), no processo do bot. */
function mountChatPrivate(router) {
  const id = (req) => {
    const n = Number(req.params.id);
    if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'Bot inválido.');
    return n;
  };
  const access = async (req) => {
    const row = svc().mustFind(id(req));
    const owner = await isOwnerRequest(req).catch(() => false);
    if (!svc().canAccess(row, { owner, clientId: req.session?.client?.id })) throw new HttpError(403, 'Este bot de atendimento não é seu.');
    return { row, owner };
  };
  const who = (req) => req.session?.client?.username || req.session?.user?.global_name || req.session?.user?.username || 'Equipe';

  // Dono
  router.get('/system/chatbots', requireOwner, wrap((req, res) => res.json({ rows: svc().list(), clients: require('../database/repositories/clientAccounts').list().map((a) => ({ id: a.id, username: a.username, display_name: a.display_name })) })));
  router.post('/system/chatbots', requireOwner, wrap((req, res) => res.status(201).json(svc().create(req.body || {}))));
  router.put('/system/chatbots/:id', requireOwner, wrap((req, res) => res.json(svc().adminUpdate(id(req), req.body || {}))));
  router.post('/system/chatbots/:id/remove', requireOwner, wrap((req, res) => res.json(svc().remove(id(req)))));

  // Cliente: só os dele
  router.get('/client/chatbots', requireClient, wrap((req, res) => res.json({ rows: svc().list({ accountId: req.session.client.id }) })));

  // Dono ou cliente dono do bot
  router.get('/chatbots/:id', wrap(async (req, res) => { const { row } = await access(req); res.json(svc().view(row, { baseUrl: svc().baseUrl() })); }));
  router.put('/chatbots/:id/config', wrap(async (req, res) => { await access(req); res.json(svc().saveConfig(id(req), req.body || {})); }));
  router.put('/chatbots/:id/secrets', wrap(async (req, res) => { await access(req); res.json(svc().saveSecrets(id(req), req.body || {})); }));
  router.get('/chatbots/:id/conversations', wrap(async (req, res) => { await access(req); res.json({ rows: svc().conversations(id(req), req.query) }); }));
  router.get('/chatbots/:id/conversations/:cid', wrap(async (req, res) => { await access(req); res.json(svc().openConversation(id(req), req.params.cid)); }));
  router.post('/chatbots/:id/conversations/:cid/reply', wrap(async (req, res) => { await access(req); res.json(await svc().agentReply(id(req), req.params.cid, req.body?.text, who(req))); }));
  router.post('/chatbots/:id/conversations/:cid/status', wrap(async (req, res) => { await access(req); res.json(svc().setStatus(id(req), req.params.cid, req.body?.status)); }));
}

module.exports = { mountChatPublic, mountChatPrivate, cors };
