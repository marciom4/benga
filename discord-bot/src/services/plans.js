'use strict';

const { DASHBOARD_MODULES, ALWAYS_PAGES, FEATURE_PAGE } = require('../config/constants');

/**
 * Recursos liberados para cada cliente. O dono escolhe as páginas do painel que o cliente comprou;
 * o resto fica escondido no painel e desligado no Discord, nos servidores do bot desse cliente.
 * Cliente sem lista (null) = tudo liberado.
 */
const SELLABLE = Object.keys(DASHBOARD_MODULES).filter((m) => !ALWAYS_PAGES.includes(m));

let cache = null;
let cachedAt = 0;
const TTL = 30_000;

/** Mapa botId → Set de páginas liberadas (só para bots que têm cliente com lista definida). */
function byBot() {
  if (cache && Date.now() - cachedAt < TTL) return cache;
  const map = new Map();
  const unrestricted = new Set();
  const guildMap = new Map();
  const now = Date.now();
  for (const a of require('../database/repositories/clientAccounts').list()) {
    const gids = parseGuilds(a.guild_ids);
    if (gids) {
      // Cliente ligado a servidores certos (entrega automática): o plano vale só nesses servidores.
      // Vencido ou desativado = só as páginas básicas (os recursos param).
      const active = a.enabled && (!a.expires_at || a.expires_at > now);
      const mods = active ? parseModules(a.modules) : [];
      for (const g of gids) guildMap.set(g, mods ? new Set([...ALWAYS_PAGES, ...mods]) : null);
      continue;
    }
    if (!a.bot_id || !a.enabled) continue;
    const botId = String(a.bot_id);
    const mods = parseModules(a.modules);
    if (!mods) { unrestricted.add(botId); continue; }
    if (!map.has(botId)) map.set(botId, new Set(ALWAYS_PAGES));
    mods.forEach((m) => map.get(botId).add(m));
  }
  // Se algum cliente do mesmo bot tem tudo liberado, o bot fica sem restrição.
  unrestricted.forEach((id) => map.delete(id));
  map.guilds = guildMap;
  cache = map;
  cachedAt = Date.now();
  return map;
}

function parseGuilds(raw) {
  if (!raw) return null;
  try { const l = Array.isArray(raw) ? raw : JSON.parse(raw); return Array.isArray(l) && l.length ? l.map(String) : null; } catch { return null; }
}

function parseModules(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  try {
    const list = Array.isArray(raw) ? raw : JSON.parse(raw);
    return Array.isArray(list) ? list.filter((m) => SELLABLE.includes(m)) : null;
  } catch { return null; }
}

/** Páginas liberadas no servidor, ou null quando não há restrição. */
function allowedPages(guildId) {
  const m = byBot();
  if (m.guilds?.has(String(guildId))) return m.guilds.get(String(guildId));
  const botId = require('../bot/registry').botIdOf(guildId);
  if (!botId) return null;
  return byBot().get(String(botId)) || null;
}

const pageAllowed = (guildId, page) => { const s = allowedPages(guildId); return !s || s.has(page); };
const featureAllowed = (guildId, feature) => { const page = FEATURE_PAGE[feature]; return !page || pageAllowed(guildId, page); };
const invalidate = () => { cache = null; };

module.exports = { SELLABLE, parseModules, parseGuilds, allowedPages, pageAllowed, featureAllowed, invalidate };
