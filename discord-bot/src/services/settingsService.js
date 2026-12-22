'use strict';

const { DEFAULT_SETTINGS } = require('../config/constants');
const repo = require('../database/repositories/guilds').settings;
const schemas = require('../validators/schemas');
const bus = require('./eventBus');
const audit = require('./auditService');

const cache = new Map(); // `${guildId}:${module}` → data

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Merges stored data over defaults (one level deep for nested plain objects). */
const LEGACY = require('../config/legacyPanels.json');
/** Mensagem salva igual ao modelo antigo (nunca editada) passa a usar o modelo novo, mais bonito. */
function isLegacy(module, key, v) {
  const old = LEGACY[`${module}.${key}`];
  const e = v?.embeds;
  return !!old && Array.isArray(e) && e.length === 1 && !v.content && e[0]?.title === old[0] && e[0]?.description === old[1];
}

function withDefaults(module, stored) {
  const defaults = clone(DEFAULT_SETTINGS[module] || {});
  if (!stored) return defaults;
  const out = { ...defaults };
  for (const [k, v] of Object.entries(stored)) {
    if (isLegacy(module, k, v)) { out[k] = { ...defaults[k], buttons: v.buttons || [] }; continue; }
    out[k] = isPlainObject(v) && isPlainObject(defaults[k]) && !('embeds' in v) ? { ...defaults[k], ...v } : v;
  }
  return out;
}

function get(guildId, module) {
  if (!DEFAULT_SETTINGS[module]) throw new Error(`Módulo de configuração desconhecido: ${module}`);
  const key = `${guildId}:${module}`;
  if (!cache.has(key)) cache.set(key, withDefaults(module, repo.get(guildId, module)));
  return cache.get(key);
}

function getAll(guildId) {
  return Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((m) => [m, get(guildId, m)]));
}

const isEnabled = (guildId, feature) => !!get(guildId, 'modules')[feature] && require('./plans').featureAllowed(guildId, feature);

/** Computes a flat list of changed keys between two objects. */
function diff(before, after, prefix = '') {
  const changes = [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const k of keys) {
    const path = prefix ? `${prefix}.${k}` : k;
    const a = before?.[k];
    const b = after?.[k];
    if (isPlainObject(a) && isPlainObject(b) && !('embeds' in b)) changes.push(...diff(a, b, path));
    else if (JSON.stringify(a) !== JSON.stringify(b)) changes.push({ key: path, old: a, new: b });
  }
  return changes;
}

/**
 * Validates, persists and broadcasts a module update.
 * @param {object} actor { id, tag, ip } — dashboard user responsible (null for system)
 * @param {boolean} partial merge with current data before validating
 */
function update(guildId, module, data, actor = null, { partial = true } = {}) {
  const schema = schemas.settings[module];
  if (!schema) throw new Error(`Módulo de configuração desconhecido: ${module}`);
  const current = get(guildId, module);
  const merged = partial ? { ...current, ...data } : data;
  // O trancamento é controlado só pelos botões Trancar/Destrancar (não some ao salvar a página).
  if (module === 'antiraid') merged.lockdown = current.lockdown ?? null;
  const parsed = schema.parse(merged);
  const changes = diff(current, parsed);
  if (!changes.length) return { data: current, changes };

  repo.set(guildId, module, parsed, actor?.id || null);
  cache.set(`${guildId}:${module}`, parsed);

  if (actor) {
    for (const c of changes) {
      audit.record({ guildId, actor, action: 'settings.update', module, key: c.key, oldValue: c.old, newValue: c.new });
    }
  }
  bus.emit('settings:updated', { guildId, module, data: parsed, changes, actor });
  bus.realtime(guildId, 'settings:updated', { module, changes: changes.map((c) => c.key), by: actor?.tag || 'sistema' });
  return { data: parsed, changes };
}

/** Internal update that bypasses validation (used for bookkeeping fields such as message IDs). */
function patchInternal(guildId, module, patch) {
  const next = { ...get(guildId, module), ...patch };
  repo.set(guildId, module, next, null);
  cache.set(`${guildId}:${module}`, next);
  return next;
}

function invalidate(guildId) {
  for (const key of cache.keys()) if (key.startsWith(`${guildId}:`)) cache.delete(key);
}

module.exports = { get, getAll, isEnabled, update, patchInternal, invalidate, diff };
