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
  brandName: process.env.BRAND_NAME || 'Benga',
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
    // false = roda só o bot, sem o painel web (ex.: hospedagens que não aceitam sites).
    enabled: bool(process.env.DASHBOARD_ENABLED, true),
  },
  storage: {
    databasePath: path.resolve(ROOT, process.env.DATABASE_PATH || './data/bot.sqlite'),
    transcriptsDir: path.resolve(ROOT, process.env.TRANSCRIPTS_DIR || './data/transcripts'),
    logRetentionDays: Number(process.env.LOG_RETENTION_DAYS ?? 90),
  },
  logLevel: process.env.LOG_LEVEL || 'info',
  isProduction: process.env.NODE_ENV === 'production',
};

config.web.redirectUri = `${config.web.baseUrl}/auth/callback`;
config.web.secureCookies = config.web.baseUrl.startsWith('https://');

/**
 * Validates mandatory variables. Returns an array of human readable problems.
 */
config.validate = function validate({ requireWeb = config.web.enabled } = {}) {
  const problems = [];
  if (!config.discord.token) problems.push('DISCORD_TOKEN não definido.');
  if (!/^\d{15,25}$/.test(config.discord.clientId)) problems.push('DISCORD_CLIENT_ID inválido ou ausente.');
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
