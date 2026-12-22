'use strict';

const crypto = require('node:crypto');
const { REST, Routes, PermissionFlagsBits } = require('discord.js');
const config = require('../config');
const repo = require('../database/repositories/bots');
const registry = require('./registry');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('bots');

const MAX_EXTRA_BOTS = Math.max(0, Number(process.env.MAX_EXTRA_BOTS ?? 10));
const TOKEN_RE = /^[\w-]{20,40}\.[\w-]{4,10}\.[\w-]{20,60}$/;

// Os tokens dos bots extras ficam criptografados no banco com uma chave derivada do token do bot principal.
const key = () => crypto.createHash('sha256').update(`extra-bot-tokens:${config.discord.token}`).digest();
function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}
function decrypt(payload) {
  try {
    const [iv, tag, data] = String(payload).split('.').map((p) => Buffer.from(p, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

class BotError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function friendlyLoginError(err) {
  const msg = String(err?.message || err);
  if (/disallowed intents/i.test(msg) || err?.code === 4014) {
    return 'O Discord recusou as permissões do bot. No Developer Portal, em Bot → Privileged Gateway Intents, ligue SERVER MEMBERS INTENT e MESSAGE CONTENT INTENT e tente de novo.';
  }
  if (/invalid token|TokenInvalid|401/i.test(msg) || err?.code === 'TokenInvalid') return 'Token inválido. Gere um novo em Developer Portal → Bot → Reset Token e cole aqui.';
  return `Não foi possível conectar: ${msg.slice(0, 200)}`;
}

// Bits de "flags" do aplicativo que indicam as permissões privilegiadas ligadas no Developer Portal.
const FLAG_MEMBERS = (1 << 14) | (1 << 15);
const FLAG_CONTENT = (1 << 18) | (1 << 19);

/** Confere o token direto com o Discord e devolve os dados do bot. */
async function inspectToken(token) {
  if (!TOKEN_RE.test(token)) throw new BotError('Isso não parece um token de bot. Copie em Developer Portal → seu aplicativo → Bot → Reset Token.');
  const rest = new REST({ version: '10' }).setToken(token);
  let user;
  let app;
  try {
    [user, app] = await Promise.all([rest.get(Routes.user()), rest.get(Routes.currentApplication())]);
  } catch (err) {
    if (err?.status === 401) throw new BotError('Token inválido. Gere um novo em Developer Portal → Bot → Reset Token e cole aqui.');
    throw new BotError(`Não foi possível falar com o Discord agora: ${err.message}`, 502);
  }
  if (!user?.bot) throw new BotError('Esse token não é de um bot.');
  const missing = [];
  if (!(app.flags & FLAG_MEMBERS)) missing.push('SERVER MEMBERS INTENT');
  if (!(app.flags & FLAG_CONTENT)) missing.push('MESSAGE CONTENT INTENT');
  if (missing.length) {
    throw new BotError(`Ligue no Developer Portal (Bot → Privileged Gateway Intents): ${missing.join(' e ')}. Depois salve e tente de novo.`);
  }
  const avatar = user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128` : null;
  return { appId: app.id || user.id, userId: user.id, name: user.global_name || user.username, username: user.username, avatar };
}

const inviteUrl = (appId) => `https://discord.com/oauth2/authorize?${new URLSearchParams({
  client_id: appId, scope: 'bot applications.commands', permissions: String(PermissionFlagsBits.Administrator),
})}`;

async function start(row) {
  await stop(row.id);
  const token = decrypt(row.token);
  if (!token) {
    repo.update(row.id, { last_error: 'Não foi possível ler o token salvo (o token do bot principal mudou?). Cole o token deste bot de novo.' });
    return false;
  }
  const { createClient } = require('./client');
  const client = createClient({ id: row.id });
  client.once('clientReady', () => {
    repo.update(row.id, { last_error: null, name: client.user.globalName || client.user.username, avatar: client.user.displayAvatarURL({ size: 128 }) });
    bus.emit('bot:status');
  });
  try {
    await client.login(token);
    logger.info(`Bot extra #${row.id} (${row.name}) conectando.`);
    return true;
  } catch (err) {
    registry.unregister(row.id);
    client.cleanup?.();
    await client.destroy().catch(() => null);
    const message = friendlyLoginError(err);
    repo.update(row.id, { last_error: message });
    logger.warn(`Bot extra #${row.id} (${row.name}) não conectou: ${message}`);
    require('../services/notify').push({ kind: 'bot', title: `Bot ${row.name || `#${row.id}`} não conectou`, body: message, link: '/dashboard/bots', dedupe: `bot-fail:${row.id}:${new Date().toISOString().slice(0, 13)}` });
    return false;
  }
}

async function stop(id) {
  const client = registry.get(id);
  if (!client || String(id) === 'main') return;
  registry.unregister(id);
  client.cleanup?.();
  await client.destroy().catch(() => null);
  bus.emit('bot:status');
}

/** Liga, no início, todos os bots extras ativos. */
/**
 * Tokens fixos no .env (EXTRA_BOT_TOKENS=token1,token2): o .env vai junto em toda atualização,
 * então esses bots voltam sozinhos mesmo se a pasta data/ for trocada por uma cópia antiga.
 */
async function importEnvTokens() {
  const tokens = String(process.env.EXTRA_BOT_TOKENS || '').split(/[\s,;]+/).map((t) => t.trim().replace(/^Bot\s+/i, '')).filter(Boolean);
  for (const token of tokens) {
    try {
      const info = await inspectToken(token);
      if (info.appId === config.discord.clientId) continue;
      const row = repo.findByApp(info.appId);
      if (!row) {
        if (repo.count() >= MAX_EXTRA_BOTS) { logger.warn(`EXTRA_BOT_TOKENS: limite de ${MAX_EXTRA_BOTS} bots extras atingido.`); break; }
        repo.create({ app_id: info.appId, name: info.name, avatar: info.avatar, token: encrypt(token), created_by: 'env' });
        logger.info(`Bot extra "${info.name}" adicionado pelo .env (EXTRA_BOT_TOKENS).`);
      } else if (decrypt(row.token) !== token) {
        repo.update(row.id, { token: encrypt(token), last_error: null, name: info.name, avatar: info.avatar });
        logger.info(`Token do bot extra "${info.name}" atualizado pelo .env (EXTRA_BOT_TOKENS).`);
      }
    } catch (err) {
      logger.warn(`EXTRA_BOT_TOKENS: um dos tokens não foi aceito (${err.message})`);
    }
  }
}

async function startAll() {
  await importEnvTokens();
  const rows = repo.list().filter((r) => r.enabled);
  if (rows.length) logger.info(`Iniciando ${rows.length} bot(s) extra(s)...`);
  for (const row of rows) await start(row); // um de cada vez: evita limite de conexões do Discord
}

async function stopAll() {
  for (const c of registry.all()) if (c.botId !== 'main') await stop(c.botId);
}

function liveInfo(id) {
  const client = registry.get(id);
  const ready = !!client?.isReady();
  return {
    online: ready,
    connecting: !!client && !ready,
    ping: ready ? client.ws.ping : null,
    guilds: ready ? client.guilds.cache.size : 0,
    members: ready ? client.guilds.cache.reduce((n, g) => n + (g.memberCount || 0), 0) : 0,
    tag: client?.user?.tag || null,
    uptime: ready ? client.uptime : 0,
  };
}

function list() {
  const main = registry.primary();
  const mainInfo = main ? {
    id: 'main', main: true, name: main.user?.globalName || main.user?.username || config.brandName, avatar: main.user?.displayAvatarURL({ size: 128 }) || null,
    app_id: config.discord.clientId, enabled: true, last_error: null, inviteUrl: inviteUrl(config.discord.clientId), ...liveInfo('main'),
  } : null;
  const extras = repo.list().map((r) => ({
    id: r.id, main: false, name: r.name, avatar: r.avatar, app_id: r.app_id, enabled: r.enabled, last_error: r.last_error, note: r.note,
    created_at: r.created_at, inviteUrl: inviteUrl(r.app_id), ...liveInfo(r.id),
  }));
  return { main: mainInfo, bots: extras, limit: MAX_EXTRA_BOTS, memory: Math.round(process.memoryUsage().rss / 1024 / 1024) };
}

async function add(token, actor) {
  token = String(token || '').trim().replace(/^Bot\s+/i, '');
  if (repo.count() >= MAX_EXTRA_BOTS) throw new BotError(`Limite de ${MAX_EXTRA_BOTS} bots extras. Aumente MAX_EXTRA_BOTS no .env se o servidor aguentar.`);
  const info = await inspectToken(token);
  if (info.appId === config.discord.clientId || info.userId === registry.primary()?.user?.id) throw new BotError('Esse é o bot principal: ele já está conectado.');
  if (repo.findByApp(info.appId)) throw new BotError('Esse bot já foi adicionado.');
  const row = repo.create({ app_id: info.appId, name: info.name, avatar: info.avatar, token: encrypt(token), created_by: actor?.id });
  await start(row);
  return repo.find(row.id);
}

async function replaceToken(id, token) {
  const row = repo.find(id);
  if (!row) throw new BotError('Bot não encontrado.', 404);
  token = String(token || '').trim().replace(/^Bot\s+/i, '');
  const info = await inspectToken(token);
  if (info.appId !== row.app_id) throw new BotError('Esse token é de outro bot. Cole o token deste mesmo bot.');
  repo.update(id, { token: encrypt(token), last_error: null, name: info.name, avatar: info.avatar });
  if (row.enabled) await start(repo.find(id));
  return repo.find(id);
}

async function setEnabled(id, enabled) {
  const row = repo.find(id);
  if (!row) throw new BotError('Bot não encontrado.', 404);
  repo.update(id, { enabled: !!enabled, ...(enabled ? {} : { last_error: null }) });
  if (enabled) await start(repo.find(id));
  else await stop(id);
  return repo.find(id);
}

async function restart(id) {
  const row = repo.find(id);
  if (!row) throw new BotError('Bot não encontrado.', 404);
  if (!row.enabled) throw new BotError('Ative o bot antes de reiniciar.');
  await start(row);
  return repo.find(id);
}

async function remove(id) {
  const row = repo.find(id);
  if (!row) throw new BotError('Bot não encontrado.', 404);
  await stop(id);
  repo.remove(id);
  return row;
}

module.exports = {
  startAll, stopAll, start, stop, list, add, replaceToken, setEnabled, restart, remove, inspectToken, inviteUrl, BotError,
  _encrypt: encrypt, _decrypt: decrypt, MAX_EXTRA_BOTS,
};
