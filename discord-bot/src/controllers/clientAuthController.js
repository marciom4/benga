'use strict';

const config = require('../config');
const { securityEvent } = require('../services/securityLog');
const { ensureCsrfToken } = require('../dashboard/middleware/csrf');
const { HttpError } = require('../utils/httpError');

/**
 * Login da área de clientes (usuário e senha criados pelo dono do bot).
 * `verify(body)` confere a senha onde as contas estão guardadas e devolve { id, username, name }.
 */
async function clientLogin(req, res, verify) {
  const origin = req.get('origin');
  if (origin && origin !== new URL(config.web.baseUrl).origin) {
    securityEvent('csrf_origin_mismatch', req, { origin });
    throw new HttpError(403, 'Origem da requisição não permitida.');
  }
  if (!req.is('application/json')) throw new HttpError(415, 'Envie os dados em JSON.');
  const body = req.body || {};
  const adminLogin = require('../services/adminLogin');
  // Login do dono (ADMIN_USERNAME / ADMIN_PASSWORD): conferido aqui mesmo, no painel.
  if (adminLogin.isAdminUsername(body.username)) {
    let admin;
    try {
      admin = adminLogin.verify(body);
    } catch (err) {
      securityEvent('admin_login_failed', req, {});
      throw new HttpError(err.status || 401, err.message);
    }
    await new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
    req.session.admin = { username: admin.username };
    ensureCsrfToken(req);
    securityEvent('admin_login', req, { username: admin.username });
    await new Promise((resolve) => req.session.save(resolve));
    return res.json({ ok: true, redirect: '/dashboard' });
  }
  let account;
  try {
    account = await verify(body);
  } catch (err) {
    securityEvent('client_login_failed', req, { username: String(req.body?.username || '').slice(0, 32) });
    if (err instanceof HttpError) throw err;
    if (err?.status) throw new HttpError(err.status, err.message);
    throw err;
  }
  if (!account?.id) throw new HttpError(502, 'Não foi possível entrar agora.');
  // Nova sessão a cada login (evita fixação de sessão).
  await new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
  req.session.client = { id: account.id, username: account.username, name: account.name };
  ensureCsrfToken(req);
  securityEvent('client_login', req, { username: account.username });
  await new Promise((resolve) => req.session.save(resolve));
  res.json({ ok: true, redirect: '/dashboard' });
}

module.exports = { clientLogin };
