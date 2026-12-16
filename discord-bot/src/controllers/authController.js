'use strict';

const config = require('../config');
const oauth = require('../services/discordOAuth');
const users = require('../database/repositories/users');
const { encrypt, decrypt, randomToken, safeEqual } = require('../services/crypto');
const { securityEvent } = require('../services/securityLog');
const { ensureCsrfToken } = require('../dashboard/middleware/csrf');
const logger = require('../utils/logger')('auth');

const simplifyGuilds = (list) => list.map((g) => ({ id: g.id, name: g.name, icon: g.icon, owner: !!g.owner, permissions: String(g.permissions) }));

function login(req, res) {
  const state = randomToken(24);
  req.session.oauthState = state;
  req.session.save(() => res.redirect(oauth.authorizeUrl(state)));
}

async function callback(req, res) {
  const { code, state, error } = req.query;
  if (error) return res.redirect('/?login=cancelled');
  if (!code || !state || !safeEqual(state, req.session.oauthState)) {
    securityEvent('oauth_state_invalid', req);
    return res.redirect('/?login=invalid');
  }
  try {
    const token = await oauth.exchangeCode(String(code));
    const [user, guilds] = await Promise.all([oauth.fetchUser(token.access_token), oauth.fetchGuilds(token.access_token)]);
    // Só o dono do bot pode entrar com o Discord. Clientes entram com usuário e senha.
    const { isOwnerId } = require('../dashboard/middleware/auth');
    if (!(await isOwnerId(req, user.id).catch(() => false))) {
      oauth.revokeToken(token.access_token);
      securityEvent('login_denied_not_owner', req, { userId: user.id, username: user.username });
      logger.warn(`Login com Discord recusado: ${user.username} (${user.id}) não é o dono do bot.`);
      return res.redirect('/?login=denied');
    }
    // Regenerate the session to prevent session fixation.
    req.session.regenerate((err) => {
      if (err) {
        logger.error('Falha ao regenerar sessão', err);
        return res.redirect('/?login=error');
      }
      req.session.user = { id: user.id, username: user.username, global_name: user.global_name, avatar: user.avatar, ownerOk: true };
      req.session.tokens = {
        access: encrypt(token.access_token),
        refresh: token.refresh_token ? encrypt(token.refresh_token) : null,
        expiresAt: Date.now() + (token.expires_in || 604800) * 1000,
      };
      req.session.guilds = simplifyGuilds(guilds);
      req.session.guildsFetchedAt = Date.now();
      ensureCsrfToken(req);
      users.upsert(user);
      securityEvent('login', req, { username: user.username });
      req.session.save(() => res.redirect('/dashboard'));
      return null;
    });
  } catch (err) {
    securityEvent('login_failed', req, { error: err.message });
    logger.warn(`Falha no login OAuth2: ${err.message}`);
    res.redirect('/?login=error');
  }
  return null;
}

async function logout(req, res) {
  const isClient = !!req.session?.client;
  const isAdmin = !!req.session?.admin;
  const access = req.session?.tokens?.access && decrypt(req.session.tokens.access);
  if (access) oauth.revokeToken(access);
  securityEvent('logout', req);
  req.session.destroy(() => {
    res.clearCookie('sid');
    res.json({ ok: true, redirect: isAdmin ? '/dono' : isClient ? '/cliente' : '/' });
  });
}

/** Returns a valid access token, refreshing it when necessary. */
async function accessToken(req) {
  const tokens = req.session.tokens;
  if (!tokens) return null;
  if (tokens.expiresAt - 60_000 > Date.now()) return decrypt(tokens.access);
  const refresh = tokens.refresh && decrypt(tokens.refresh);
  if (!refresh) return null;
  const fresh = await oauth.refreshToken(refresh);
  req.session.tokens = {
    access: encrypt(fresh.access_token),
    refresh: fresh.refresh_token ? encrypt(fresh.refresh_token) : tokens.refresh,
    expiresAt: Date.now() + (fresh.expires_in || 604800) * 1000,
  };
  return fresh.access_token;
}

async function me(req, res) {
  const { user, client, admin } = req.session;
  if (admin) {
    return res.json({
      user: { id: 'admin', username: admin.username, global_name: admin.username, avatarUrl: null },
      isAdminLogin: true,
      csrfToken: ensureCsrfToken(req),
      isOwner: true,
      brandName: config.brandName,
      inviteUrl: oauth.botInviteUrl(),
    });
  }
  if (client) {
    return res.json({
      user: { id: `client:${client.id}`, username: client.username, global_name: client.name, avatarUrl: null },
      isClient: true,
      csrfToken: ensureCsrfToken(req),
      isOwner: false,
      brandName: config.brandName,
      inviteUrl: null,
    });
  }
  return res.json({
    user: {
      ...user,
      avatarUrl: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128` : `https://cdn.discordapp.com/embed/avatars/${(BigInt(user.id) >> 22n) % 6n}.png`,
    },
    csrfToken: ensureCsrfToken(req),
    isOwner: await require('../dashboard/middleware/auth').isOwnerRequest(req).catch(() => false),
    brandName: config.brandName,
    inviteUrl: oauth.botInviteUrl(),
  });
}

module.exports = { login, callback, logout, me, accessToken, simplifyGuilds };
