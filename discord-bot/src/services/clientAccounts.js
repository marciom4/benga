'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { z } = require('zod');
const repo = require('../database/repositories/clientAccounts');

const scrypt = promisify(crypto.scrypt);
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
const DAY = 86_400_000;

class ClientError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(String(password), salt, 32);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

async function verifyPassword(password, stored) {
  const [kind, salt, hash] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = await scrypt(String(password), Buffer.from(salt, 'base64url'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const isExpired = (a) => !!a.expires_at && a.expires_at < Date.now();
const isActive = (a) => !!a && a.enabled && !isExpired(a);

// Hash de mentira para gastar o mesmo tempo quando o usuário não existe (não revela quais usuários existem).
let dummyHash = null;

/** Confere usuário e senha. Bloqueia por 15 minutos depois de 5 erros seguidos. */
async function authenticate(username, password) {
  username = String(username || '').trim();
  password = String(password || '');
  if (!username || !password || username.length > 32 || password.length > 128) throw new ClientError('Usuário ou senha incorretos.', 401);
  const account = repo.findByUsername(username);
  if (!account) {
    dummyHash ??= await hashPassword('x');
    await verifyPassword(password, dummyHash);
    throw new ClientError('Usuário ou senha incorretos.', 401);
  }
  if (account.locked_until && account.locked_until > Date.now()) {
    const minutes = Math.ceil((account.locked_until - Date.now()) / 60_000);
    throw new ClientError(`Muitas tentativas erradas. Tente de novo em ${minutes} minuto(s).`, 429);
  }
  if (!(await verifyPassword(password, account.password_hash))) {
    const fails = (account.failed_logins || 0) + 1;
    repo.update(account.id, fails >= MAX_FAILS ? { failed_logins: 0, locked_until: Date.now() + LOCK_MS } : { failed_logins: fails });
    throw new ClientError('Usuário ou senha incorretos.', 401);
  }
  if (!account.enabled) throw new ClientError('Esta conta está desativada. Fale com o suporte.', 403);
  repo.update(account.id, { failed_logins: 0, locked_until: null, last_login_at: Date.now() });
  return account;
}

const sessionOf = (a) => ({ id: a.id, username: a.username, name: a.display_name || a.username });

// ───────────────────────── Cadastro (dono do bot) ─────────────────────────

const text = (max) => z.preprocess((v) => (v === '' || v === undefined ? null : v), z.string().trim().max(max).nullable());
const accountSchema = z.object({
  username: z.string().trim().min(3, 'O usuário precisa ter pelo menos 3 caracteres.').max(32, 'O usuário pode ter no máximo 32 caracteres.')
    .regex(/^[\p{L}\d._-]+$/u, 'Use só letras, números, ponto, hífen ou sublinhado no usuário (sem espaços).'),
  display_name: text(60),
  bot_id: z.preprocess((v) => (v === '' || v === undefined ? null : String(v)), z.string().regex(/^(main|\d{1,10})$/, 'Bot inválido.').nullable()),
  plan: text(60),
  expires_at: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.number().int().positive().nullable()),
  notice: text(1000),
  support: text(200),
  enabled: z.boolean().default(true),
  modules: z.array(z.string()).nullable().default(null),
});
const passwordSchema = z.string().min(6, 'A senha precisa ter pelo menos 6 caracteres.').max(128, 'A senha pode ter no máximo 128 caracteres.');

function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) throw new ClientError(r.error.issues[0].message);
  if (r.data && typeof r.data === 'object' && 'modules' in r.data) r.data.modules = require('./plans').parseModules(r.data.modules);
  return r.data;
}

function botExists(botId) {
  if (!botId || botId === 'main') return true;
  return !!require('../database/repositories/bots').find(Number(botId));
}

const publicAccount = (a) => a && ({
  id: a.id, username: a.username, display_name: a.display_name, bot_id: a.bot_id, plan: a.plan, expires_at: a.expires_at, notice: a.notice, support: a.support,
  enabled: a.enabled, modules: require('./plans').parseModules(a.modules), guild_ids: require('./plans').parseGuilds(a.guild_ids), expired: isExpired(a), last_login_at: a.last_login_at, locked: !!(a.locked_until && a.locked_until > Date.now()), created_at: a.created_at,
});

async function create(body, actor) {
  const data = parse(accountSchema, body || {});
  const password = parse(passwordSchema, String(body?.password || ''));
  if (!botExists(data.bot_id)) throw new ClientError('O bot escolhido não existe mais.');
  if (repo.findByUsername(data.username)) throw new ClientError('Já existe um cliente com esse usuário.');
  const created = repo.create({ ...data, password_hash: await hashPassword(password), created_by: actor?.id || null });
  require('./plans').invalidate();
  return publicAccount(created);
}

async function update(id, body) {
  const current = repo.find(id);
  if (!current) throw new ClientError('Cliente não encontrado.', 404);
  const data = parse(accountSchema, { ...publicAccount(current), ...body });
  if (!botExists(data.bot_id)) throw new ClientError('O bot escolhido não existe mais.');
  const other = repo.findByUsername(data.username);
  if (other && other.id !== id) throw new ClientError('Já existe um cliente com esse usuário.');
  const fields = { ...data };
  if (body?.password) fields.password_hash = await hashPassword(parse(passwordSchema, String(body.password)));
  if (body?.unlock) Object.assign(fields, { locked_until: null, failed_logins: 0 });
  const updated = repo.update(id, fields);
  require('./plans').invalidate();
  return publicAccount(updated);
}

function remove(id) {
  try { require('./oauthLinks').removeSubject(`client:${id}`); } catch { /* tabela ainda não criada */ }
  const current = repo.find(id);
  if (!current) throw new ClientError('Cliente não encontrado.', 404);
  repo.remove(id);
  require('./plans').invalidate();
  return publicAccount(current);
}

// ───────────────────────── Portal do cliente ─────────────────────────

function portal(accountId) {
  const a = repo.find(accountId);
  if (!a || !a.enabled) throw new ClientError('Sessão encerrada. Entre de novo.', 401);
  const registry = require('../bot/registry');
  const manager = require('../bot/manager');
  const config = require('../config');
  const client = a.bot_id ? registry.get(a.bot_id) : null;
  const ready = !!client?.isReady();
  let bot = null;
  if (a.bot_id) {
    const row = a.bot_id === 'main' ? null : require('../database/repositories/bots').find(Number(a.bot_id));
    const appId = a.bot_id === 'main' ? config.discord.clientId : row?.app_id;
    bot = {
      exists: a.bot_id === 'main' || !!row,
      name: client?.user ? (client.user.globalName || client.user.username) : (row?.name || config.brandName),
      avatar: client?.user?.displayAvatarURL({ size: 128 }) || row?.avatar || null,
      online: ready,
      ping: ready ? client.ws.ping : null,
      inviteUrl: appId ? manager.inviteUrl(appId) : null,
    };
  }
  const guilds = ready ? [...client.guilds.cache.values()]
    .filter((g) => registry.clientFor(g.id) === client)
    .filter((g) => { const gids = require('./plans').parseGuilds(a.guild_ids); return !gids || gids.includes(g.id); })
    .map((g) => ({ id: g.id, name: g.name, icon: g.iconURL({ size: 128 }), memberCount: g.memberCount }))
    .sort((x, y) => y.memberCount - x.memberCount) : [];
  const daysLeft = a.expires_at ? Math.ceil((a.expires_at - Date.now()) / DAY) : null;
  const { DASHBOARD_MODULES } = require('../config/constants');
  const mods = require('./plans').parseModules(a.modules);
  const features = (mods || require('./plans').SELLABLE).map((m) => DASHBOARD_MODULES[m]);
  return { account: publicAccount(a), active: isActive(a), daysLeft, bot, guilds, features, allFeatures: !mods };
}

/** Acesso de um cliente a um servidor: só servidores atendidos pelo bot que ele comprou, com o plano em dia. */
function canManageGuild(accountId, guildId) {
  const a = repo.find(accountId);
  if (!isActive(a) || !a.bot_id) return false;
  const gids = require('./plans').parseGuilds(a.guild_ids);
  if (gids) return gids.includes(String(guildId));
  return require('../bot/registry').botIdOf(guildId) === String(a.bot_id);
}

module.exports = {
  authenticate, sessionOf, create, update, remove, portal, canManageGuild, publicAccount, isActive, hashPassword, verifyPassword, ClientError,
  list: () => repo.list().map(publicAccount),
};
