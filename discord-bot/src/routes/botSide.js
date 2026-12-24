'use strict';

/**
 * Rotas que precisam do processo do bot (bots extras e contas de clientes, que ficam no banco do bot).
 * Montadas no painel quando bot e painel rodam juntos, e no servidor interno da ponte em MODE=bot.
 */
const { asyncHandler: h, HttpError } = require('../utils/httpError');
const { requireOwner, requireClient } = require('../dashboard/middleware/auth');
const bots = require('../controllers/botsController');
const accounts = require('../services/clientAccounts');
const { securityEvent } = require('../services/securityLog');

const wrap = (fn) => h(async (req, res) => {
  try {
    return await fn(req, res);
  } catch (err) {
    if (err instanceof accounts.ClientError) throw new HttpError(err.status, err.message);
    throw err;
  }
});
const idOf = (req) => {
  const id = Number(req.params.clientId);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Cliente inválido.');
  return id;
};

function mountBotSide(router) {
  require('./support').mountSupportPrivate(router);
  // Contas conectadas (Google, GitHub...) de quem está logado: dono ou cliente.
  const links = require('../services/oauthLinks');
  const me = (req) => { const s = links.subjectOf(req.session); if (!s) throw new HttpError(401, 'Não autenticado.'); return s; };
  router.get('/me/connections', h((req, res) => res.json({ rows: links.list(me(req)) })));
  router.post('/me/connections/:provider/remove', h((req, res) => {
    if (!links.PROVIDERS.includes(req.params.provider)) throw new HttpError(400, 'Serviço inválido.');
    const rows = links.unlink(me(req), req.params.provider);
    securityEvent('oauth_unlinked', req, { provider: req.params.provider });
    res.json({ rows });
  }));
  // Página de vendas do site (dono)
  const salesPage = require('../services/salesPage');
  router.get('/system/sales-page', requireOwner, h((req, res) => res.json({ content: salesPage.load(), defaults: salesPage.DEFAULT })));
  router.put('/system/sales-page', requireOwner, h((req, res) => {
    try {
      res.json({ content: salesPage.save(req.body) });
    } catch (err) {
      if (err instanceof salesPage.SalesPageError) throw new HttpError(400, err.message);
      throw err;
    }
  }));

  // Bots extras (dono)
  router.get('/system/bots', requireOwner, h(bots.list));
  router.post('/system/bots', requireOwner, h(bots.add));
  router.put('/system/bots/:botId/token', requireOwner, h(bots.updateToken));
  router.post('/system/bots/:botId/toggle', requireOwner, h(bots.toggle));
  router.post('/system/bots/:botId/restart', requireOwner, h(bots.restart));
  router.post('/system/bots/:botId/remove', requireOwner, h(bots.remove));

  // Central DRN: gestão do negócio (dono)
  const biz = require('../services/business');
  const bw = (fn) => h(async (req, res) => {
    try { return await fn(req, res); } catch (err) {
      if (err instanceof biz.BizError) throw new HttpError(err.status, err.message);
      throw err;
    }
  });
  const bid = (req) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Item inválido.');
    return id;
  };
  const KINDS = new Set(Object.keys(biz.TABLE));
  const kind = (req) => { if (!KINDS.has(req.params.kind)) throw new HttpError(404, 'Rota não encontrada.'); return req.params.kind; };
  router.get('/system/biz/overview', requireOwner, bw((req, res) => res.json(biz.overview())));
  router.get('/system/biz/deals', requireOwner, bw((req, res) => res.json(biz.dealsList(req.query))));
  router.get('/system/biz/clients', requireOwner, bw((req, res) => res.json(biz.clientsList())));
  router.get('/system/biz/finance', requireOwner, bw((req, res) => res.json(biz.finance(String(req.query.month || '')))));
  router.get('/system/biz/finance/csv', requireOwner, bw((req, res) => res.json(biz.csv(String(req.query.month || '')))));
  router.get('/system/biz/tasks', requireOwner, bw((req, res) => res.json(biz.tasksList())));
  router.get('/system/biz/projects', requireOwner, bw((req, res) => res.json(biz.projectsList())));
  router.post('/system/biz/deals/:id/pay', requireOwner, bw((req, res) => res.json(biz.pay(bid(req), req.body || {}))));
  router.post('/system/biz/deals/:id/unpay', requireOwner, bw((req, res) => res.json(biz.unpay(bid(req), req.body?.part))));
  const notify = require('../services/notify');
  router.get('/system/biz/notifications', requireOwner, bw((req, res) => res.json(notify.list({ limit: req.query.limit, unread: req.query.unread === '1' }))));
  router.post('/system/biz/notifications/read', requireOwner, bw((req, res) => res.json({ unread: notify.markRead(req.body?.id === 'all' ? 'all' : bid({ params: { id: req.body?.id } })) })));
  router.post('/system/biz/notifications/clear', requireOwner, bw((req, res) => res.json(notify.clear())));
  router.post('/system/biz/goal', requireOwner, bw((req, res) => {
    const v = Math.round(Number(req.body?.value) * 100);
    if (!Number.isFinite(v) || v < 0 || v > 1e11) throw new HttpError(400, 'Valor inválido.');
    notify.meta.set('goal:monthly', v);
    res.json({ goal: v });
  }));
  router.get('/system/biz/deliveries', requireOwner, bw((req, res) => res.json({ rows: require('../systems/botDelivery').listAll() })));
  router.post('/system/biz/deliveries/:id/:action', requireOwner, h(async (req, res) => {
    try { res.json(await require('../systems/botDelivery').adminAction(bid(req), String(req.params.action), req.body || {})); } catch (err) { throw new HttpError(err.status || 400, err.message); }
  }));
  router.post('/system/biz/:kind', requireOwner, bw((req, res) => res.status(201).json(biz.create(kind(req), req.body))));
  router.put('/system/biz/:kind/:id', requireOwner, bw((req, res) => res.json(biz.update(kind(req), bid(req), req.body))));
  router.post('/system/biz/:kind/:id/remove', requireOwner, bw((req, res) => res.json(biz.remove(kind(req), bid(req)))));

  // Contas de clientes (dono)
  router.get('/system/clients', requireOwner, wrap((req, res) => {
    const list = require('../bot/manager').list();
    const botOptions = [list.main, ...list.bots].filter(Boolean).map((b) => ({ id: String(b.id), name: b.name, main: b.main }));
    const { DASHBOARD_MODULES } = require('../config/constants');
    const modules = require('../services/plans').SELLABLE.map((id) => ({ id, label: DASHBOARD_MODULES[id] }));
    res.json({ clients: accounts.list(), bots: botOptions, modules });
  }));
  router.post('/system/clients', requireOwner, wrap(async (req, res) => {
    const a = await accounts.create(req.body, req.actor);
    securityEvent('client_account', req, { action: 'create', clientId: a.id, username: a.username });
    res.status(201).json(a);
  }));
  router.put('/system/clients/:clientId', requireOwner, wrap(async (req, res) => {
    const a = await accounts.update(idOf(req), req.body || {});
    securityEvent('client_account', req, { action: req.body?.password ? 'update+password' : 'update', clientId: a.id, username: a.username });
    res.json(a);
  }));
  router.post('/system/clients/:clientId/remove', requireOwner, wrap((req, res) => {
    const a = accounts.remove(idOf(req));
    securityEvent('client_account', req, { action: 'remove', clientId: a.id, username: a.username });
    res.json({ ok: true });
  }));

  // Bots de atendimento (site, WhatsApp, Instagram)
  require('./chat').mountChatPrivate(router);

  // Portal do cliente
  router.get('/client/portal', requireClient, wrap((req, res) => res.json(accounts.portal(req.session.client.id))));
}

/** Confere usuário e senha (no processo do bot). Usado pelo login e pela ponte. */
async function verifyClientLogin(body) {
  const account = await accounts.authenticate(body?.username, body?.password);
  return accounts.sessionOf(account);
}

module.exports = { mountBotSide, verifyClientLogin };
