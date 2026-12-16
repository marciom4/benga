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

  // Portal do cliente
  router.get('/client/portal', requireClient, wrap((req, res) => res.json(accounts.portal(req.session.client.id))));
}

/** Confere usuário e senha (no processo do bot). Usado pelo login e pela ponte. */
async function verifyClientLogin(body) {
  const account = await accounts.authenticate(body?.username, body?.password);
  return accounts.sessionOf(account);
}

module.exports = { mountBotSide, verifyClientLogin };
