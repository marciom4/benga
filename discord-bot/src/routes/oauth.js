'use strict';

/**
 * Entrar e ligar contas com Google, GitHub, Microsoft e Discord (OAuth 2.0).
 * Roda no painel. As ligações ficam no banco do bot: em MODE=panel o painel pergunta pela ponte.
 *
 * Variáveis no .env do painel (Render):
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 *   GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET
 *   MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET
 *   Discord usa DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET (já existem).
 * URL de retorno de cada um: BASE_URL/auth/oauth/<serviço>/callback
 */
const crypto = require('node:crypto');
const express = require('express');
const config = require('../config');
const { authLimiter } = require('../dashboard/middleware/rateLimits');
const { securityEvent } = require('../services/securityLog');
const { ensureCsrfToken } = require('../dashboard/middleware/csrf');
const logger = require('../utils/logger')('oauth');

const env = (k) => String(process.env[k] || '').trim();

const PROVIDERS = {
  google: {
    label: 'Google',
    id: () => env('GOOGLE_CLIENT_ID'), secret: () => env('GOOGLE_CLIENT_SECRET'),
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile', extra: { prompt: 'select_account' },
    async profile(token) {
      const u = await getJson('https://openidconnect.googleapis.com/v1/userinfo', token);
      return { id: u.sub, email: u.email, name: u.name };
    },
  },
  github: {
    label: 'GitHub',
    id: () => env('GITHUB_CLIENT_ID'), secret: () => env('GITHUB_CLIENT_SECRET'),
    authorize: 'https://github.com/login/oauth/authorize', token: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email', extra: {},
    async profile(token) {
      const u = await getJson('https://api.github.com/user', token);
      return { id: u.id, email: u.email, name: u.name || u.login };
    },
  },
  microsoft: {
    label: 'Microsoft',
    id: () => env('MICROSOFT_CLIENT_ID'), secret: () => env('MICROSOFT_CLIENT_SECRET'),
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'openid email profile User.Read', extra: { prompt: 'select_account' },
    async profile(token) {
      const u = await getJson('https://graph.microsoft.com/oidc/userinfo', token);
      return { id: u.sub, email: u.email, name: u.name };
    },
  },
  discord: {
    label: 'Discord',
    id: () => config.discord.clientId, secret: () => config.discord.clientSecret,
    authorize: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token',
    scope: 'identify', extra: { prompt: 'none' },
    async profile(token) {
      const u = await getJson('https://discord.com/api/users/@me', token);
      return { id: u.id, email: null, name: u.global_name || u.username };
    },
  },
};

const configured = (p) => !!(PROVIDERS[p]?.id() && PROVIDERS[p]?.secret());
const callbackUrl = (p) => `${config.web.baseUrl}/auth/oauth/${p}/callback`;

async function getJson(url, token) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'User-Agent': 'drn-painel' }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`perfil recusado (${r.status})`);
  return r.json();
}

async function exchange(p, code, verifier) {
  const def = PROVIDERS[p];
  const body = new URLSearchParams({
    client_id: def.id(), client_secret: def.secret(), code, grant_type: 'authorization_code', redirect_uri: callbackUrl(p),
  });
  if (verifier && p !== 'github') body.set('code_verifier', verifier);
  const r = await fetch(def.token, { method: 'POST', body, headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10_000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) throw new Error(data.error_description || data.error || `troca recusada (${r.status})`);
  return data.access_token;
}

/** Fala com o banco do bot: direto (tudo junto) ou pela ponte (MODE=panel). */
async function backend(req, op, body) {
  const bridge = req.app.get('bridge');
  if (!bridge) {
    const links = require('../services/oauthLinks');
    try {
      return op === 'resolve' ? links.resolve(body) : { rows: links.link(body) };
    } catch (err) { err.status ??= 500; throw err; }
  }
  if (!bridge.connected()) { const e = new Error('O sistema está iniciando. Tente de novo em alguns segundos.'); e.status = 503; throw e; }
  const result = await bridge.request({ method: 'POST', url: `/client-auth/oauth/${op}`, body, ip: req.ip, session: {} });
  let data = {};
  try { data = JSON.parse(Buffer.from(result.body || []).toString('utf8') || '{}'); } catch { /* resposta inválida */ }
  if (result.status !== 200) { const e = new Error(data.error || 'Não foi possível concluir agora.'); e.status = result.status || 502; throw e; }
  return data;
}

const subjectOf = (s) => (s?.admin || s?.user?.ownerOk ? 'owner' : s?.client?.id ? `client:${s.client.id}` : null);
const b64url = (buf) => buf.toString('base64url');
const saveSession = (req) => new Promise((resolve) => req.session.save(resolve));
const regenerate = (req) => new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));

const router = express.Router();

// Quais serviços estão configurados (as telas de login mostram só esses botões).
router.get('/providers', (req, res) => {
  res.json({ providers: Object.keys(PROVIDERS).filter((p) => p !== 'discord' || env('OAUTH_DISCORD') === '1').filter(configured).map((p) => ({ id: p, label: PROVIDERS[p].label })), all: Object.entries(PROVIDERS).map(([id, d]) => ({ id, label: d.label, configured: configured(id) && (id !== 'discord' || env('OAUTH_DISCORD') === '1') })) });
});

// Início: /auth/oauth/google/start?mode=login|link&from=/cliente
router.get('/:provider/start', authLimiter, async (req, res) => {
  const p = req.params.provider;
  const mode = req.query.mode === 'link' ? 'link' : 'login';
  const from = ['/cliente', '/dono'].includes(req.query.from) ? req.query.from : '/cliente';
  if (!PROVIDERS[p]) return res.redirect(`${from}?erro=${encodeURIComponent('Serviço não suportado.')}`);
  if (!configured(p)) return res.redirect(`${mode === 'link' ? '/dashboard/preferencias' : from}?erro=${encodeURIComponent(`Entrar com ${PROVIDERS[p].label} ainda não foi configurado pelo dono do painel.`)}`);
  if (mode === 'link' && !subjectOf(req.session)) return res.redirect(`${from}?erro=${encodeURIComponent('Entre primeiro para ligar uma conta.')}`);
  const state = b64url(crypto.randomBytes(24));
  const verifier = b64url(crypto.randomBytes(32));
  req.session.oauth = { state, verifier, provider: p, mode, from, at: Date.now() };
  await saveSession(req);
  const def = PROVIDERS[p];
  const q = new URLSearchParams({ client_id: def.id(), redirect_uri: callbackUrl(p), response_type: 'code', scope: def.scope, state, ...def.extra });
  if (p !== 'github') { q.set('code_challenge', b64url(crypto.createHash('sha256').update(verifier).digest())); q.set('code_challenge_method', 'S256'); }
  res.redirect(`${def.authorize}?${q}`);
});

router.get('/:provider/callback', authLimiter, async (req, res) => {
  const p = req.params.provider;
  const st = req.session?.oauth;
  const fail = (msg, to) => res.redirect(`${to || st?.from || '/cliente'}?erro=${encodeURIComponent(msg)}`);
  if (req.session) delete req.session.oauth;
  if (!st || st.provider !== p || !PROVIDERS[p] || Date.now() - st.at > 10 * 60_000) return fail('O login expirou. Tente de novo.');
  if (!req.query.state || typeof req.query.state !== 'string' || !crypto.timingSafeEqual(Buffer.from(String(req.query.state).padEnd(64).slice(0, 64)), Buffer.from(st.state.padEnd(64).slice(0, 64)))) {
    securityEvent('oauth_state_mismatch', req, { provider: p });
    return fail('Não foi possível confirmar o login. Tente de novo.');
  }
  if (req.query.error || !req.query.code) return fail('Login cancelado.', st.mode === 'link' ? '/dashboard/preferencias' : undefined);
  let profile;
  try {
    const token = await exchange(p, String(req.query.code), st.verifier);
    profile = await PROVIDERS[p].profile(token);
    if (!profile?.id) throw new Error('perfil sem ID');
  } catch (err) {
    logger.warn(`${p}: ${err.message}`);
    return fail(`Não foi possível entrar com ${PROVIDERS[p].label}. Tente de novo.`, st.mode === 'link' ? '/dashboard/preferencias' : undefined);
  }
  const ext = { provider: p, providerId: String(profile.id), email: profile.email || null, name: profile.name || null };

  try {
    if (st.mode === 'link') {
      const subject = subjectOf(req.session);
      if (!subject) return fail('Sua sessão terminou. Entre de novo.');
      await backend(req, 'link', { ...ext, subject });
      securityEvent('oauth_linked', req, { provider: p });
      await saveSession(req);
      return res.redirect(`/dashboard/preferencias?ok=${encodeURIComponent(`Conta ${PROVIDERS[p].label} conectada.`)}`);
    }
    const who = await backend(req, 'resolve', ext);
    await regenerate(req);
    if (who.owner) {
      req.session.admin = { username: env('ADMIN_USERNAME') || 'dono', via: p };
      securityEvent('admin_login', req, { via: p });
    } else if (who.account?.id) {
      req.session.client = who.account;
      securityEvent('client_login', req, { username: who.account.username, via: p });
    } else return fail('Não foi possível entrar agora.');
    ensureCsrfToken(req);
    await saveSession(req);
    return res.redirect('/dashboard');
  } catch (err) {
    securityEvent('oauth_login_failed', req, { provider: p, status: err.status });
    return fail(err.status && err.status < 500 ? err.message : 'Não foi possível entrar agora.', st.mode === 'link' ? '/dashboard/preferencias' : undefined);
  }
});

module.exports = router;
module.exports.PROVIDERS = PROVIDERS;
