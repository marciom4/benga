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
  for (const a of require('../database/repositories/clientAccounts').list()) {
    if (!a.bot_id || !a.enabled) continue;
    const botId = String(a.bot_id);
    const mods = parseModules(a.modules);
    if (!mods) { unrestricted.add(botId); continue; }
    if (!map.has(botId)) map.set(botId, new Set(ALWAYS_PAGES));
    mods.forEach((m) => map.get(botId).add(m));
  }
  // Se algum cliente do mesmo bot tem tudo liberado, o bot fica sem restrição.
  unrestricted.forEach((id) => map.delete(id));
  cache = map;
  cachedAt = Date.now();
  return map;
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
  const botId = require('../bot/registry').botIdOf(guildId);
  if (!botId) return null;
  return byBot().get(String(botId)) || null;
}

const pageAllowed = (guildId, page) => { const s = allowedPages(guildId); return !s || s.has(page); };
const featureAllowed = (guildId, feature) => { const page = FEATURE_PAGE[feature]; return !page || pageAllowed(guildId, page); };
const invalidate = () => { cache = null; };

module.exports = { SELLABLE, parseModules, allowedPages, pageAllowed, featureAllowed, invalidate };
