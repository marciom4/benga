'use strict';

const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const ROOT = path.resolve(__dirname, '../..');

function bool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function list(value) {
  return String(value || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

const config = {
  root: ROOT,
  brandName: process.env.BRAND_NAME || 'DRN',
  privacy: {
    contact: (process.env.PRIVACY_CONTACT || '').trim(),
    updated: (process.env.PRIVACY_UPDATED || '9 de dezembro de 2026').trim(),
  },
  discord: {
    token: process.env.DISCORD_TOKEN || '',
    clientId: process.env.DISCORD_CLIENT_ID || '',
    clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
    devGuildId: process.env.DEV_GUILD_ID || '',
    autoDeployCommands: bool(process.env.AUTO_DEPLOY_COMMANDS, true),
    ownerIds: list(process.env.OWNER_IDS),
  },
  web: {
    baseUrl: (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
    port: Number(process.env.PORT) || 3000,
    // Interface de rede do painel. Use 127.0.0.1 quando o acesso externo vier por um túnel (Tailscale/Cloudflare).
    host: process.env.HOST || undefined,
    sessionSecret: process.env.SESSION_SECRET || '',
    sessionTtlMs: (Number(process.env.SESSION_TTL_HOURS) || 168) * 3600 * 1000,
    trustProxy: bool(process.env.TRUST_PROXY, false),
  },
  /**
   * MODE: all   = bot + painel no mesmo processo (padrão)
   *       bot   = somente o bot (com PANEL_URL, conecta-se a um painel remoto pela ponte)
   *       panel = somente o painel; repassa os pedidos ao bot conectado pela ponte
   * DASHBOARD_ENABLED=false continua valendo como sinônimo de MODE=bot.
   */
  mode: (() => {
    const m = String(process.env.MODE || '').toLowerCase();
    if (['all', 'bot', 'panel'].includes(m)) return m;
    return bool(process.env.DASHBOARD_ENABLED, true) ? 'all' : 'bot';
  })(),
  bridge: {
    // Endereço público do painel remoto (usado pelo bot em MODE=bot).
    panelUrl: (process.env.PANEL_URL || '').replace(/\/+$/, ''),
    // Senha compartilhada entre bot e painel (mesmo valor nos dois lados, 32+ caracteres).
    secret: process.env.BRIDGE_SECRET || '',
  },
  storage: {
    databasePath: path.resolve(ROOT, process.env.DATABASE_PATH || './data/bot.sqlite'),
    transcriptsDir: path.resolve(ROOT, process.env.TRANSCRIPTS_DIR || './data/transcripts'),
    logRetentionDays: Number(process.env.LOG_RETENTION_DAYS ?? 90),
    // Cópia automática do banco na DM do dono (restaura sozinha depois de uma atualização). CLOUD_BACKUP=false desliga.
    cloudBackup: !/^(0|false|no|nao|não)$/i.test(process.env.CLOUD_BACKUP || ''),
  },
  ai: {
    // Chave da API do Claude (console.anthropic.com). Sem ela a IA fica desligada.
    apiKey: (process.env.ANTHROPIC_API_KEY || '').trim(),
    model: (process.env.AI_MODEL || 'claude-opus-5-5').trim(),
  },
  twitch: {
    // Opcional: para avisar quando um canal da Twitch entra ao vivo (dev.twitch.tv/console).
    clientId: (process.env.TWITCH_CLIENT_ID || '').trim(),
    clientSecret: (process.env.TWITCH_CLIENT_SECRET || '').trim(),
  },
  logLevel: process.env.LOG_LEVEL || 'info',
  isProduction: process.env.NODE_ENV === 'production',
};

config.web.redirectUri = `${config.web.baseUrl}/auth/callback`;
config.web.secureCookies = config.web.baseUrl.startsWith('https://');

config.web.enabled = config.mode !== 'bot';
config.runsBot = config.mode !== 'panel';

/**
 * Validates mandatory variables. Returns an array of human readable problems.
 */
config.validate = function validate({ requireWeb = config.web.enabled } = {}) {
  const problems = [];
  if (config.runsBot && !config.discord.token) problems.push('DISCORD_TOKEN não definido.');
  if (!/^\d{15,25}$/.test(config.discord.clientId)) problems.push('DISCORD_CLIENT_ID inválido ou ausente.');
  const needsBridge = config.mode === 'panel' || (config.mode === 'bot' && config.bridge.panelUrl);
  if (needsBridge && config.bridge.secret.length < 32) problems.push('BRIDGE_SECRET deve ter pelo menos 32 caracteres (o mesmo valor no bot e no painel).');
  if (config.mode === 'bot' && config.bridge.panelUrl) {
    try {
      new URL(config.bridge.panelUrl);
    } catch {
      problems.push('PANEL_URL inválida.');
    }
  }
  if (requireWeb) {
    if (!config.discord.clientSecret) problems.push('DISCORD_CLIENT_SECRET não definido.');
    if (config.web.sessionSecret.length < 32) problems.push('SESSION_SECRET deve ter pelo menos 32 caracteres.');
    try {
      new URL(config.web.baseUrl);
    } catch {
      problems.push('BASE_URL inválida.');
    }
  }
  return problems;
};

module.exports = config;
