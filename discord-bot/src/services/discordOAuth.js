'use strict';

const config = require('../config');

const API = 'https://discord.com/api/v10';
const SCOPES = ['identify', 'guilds'];

function authorizeUrl(state) {
  const params = new URLSearchParams({
    client_id: config.discord.clientId,
    redirect_uri: config.web.redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    state,
    prompt: 'none',
  });
  return `https://discord.com/oauth2/authorize?${params}`;
}

function botInviteUrl(guildId) {
  const params = new URLSearchParams({
    client_id: config.discord.clientId,
    scope: 'bot applications.commands',
    permissions: '8',
  });
  if (guildId) {
    params.set('guild_id', guildId);
    params.set('disable_guild_select', 'true');
  }
  return `https://discord.com/oauth2/authorize?${params}`;
}

async function request(path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, signal: AbortSignal.timeout(10_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error_description || body.message || `Discord respondeu ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

function exchangeCode(code) {
  return request('/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.discord.clientId,
      client_secret: config.discord.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.web.redirectUri,
    }),
  });
}

function refreshToken(refresh) {
  return request('/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.discord.clientId,
      client_secret: config.discord.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refresh,
    }),
  });
}

function revokeToken(token) {
  return request('/oauth2/token/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.discord.clientId, client_secret: config.discord.clientSecret, token }),
  }).catch(() => null);
}

const fetchUser = (token) => request('/users/@me', { headers: { Authorization: `Bearer ${token}` } });
const fetchGuilds = (token) => request('/users/@me/guilds', { headers: { Authorization: `Bearer ${token}` } });

module.exports = { authorizeUrl, botInviteUrl, exchangeCode, refreshToken, revokeToken, fetchUser, fetchGuilds };
