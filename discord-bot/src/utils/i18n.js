'use strict';

const locales = {
  'pt-BR': require('../locales/pt-BR'),
  'en-US': require('../locales/en-US'),
};

const FALLBACK = 'pt-BR';

function languageOf(guildId) {
  if (!guildId) return FALLBACK;
  if (locales[guildId]) return guildId; // a language code was passed
  try {
    // Lazy require to avoid circular dependency at module load.
    return require('../services/settingsService').get(guildId, 'general').language || FALLBACK;
  } catch {
    return FALLBACK;
  }
}

function interpolate(str, vars) {
  return str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

/**
 * Translates a key for a guild (or language code).
 * t(guild.id, 'tickets.created', { channel: '#x' })
 */
function t(guildOrLang, key, vars = {}) {
  const lang = languageOf(guildOrLang);
  const str = locales[lang]?.[key] ?? locales[FALLBACK][key] ?? key;
  return interpolate(str, vars);
}

/** Returns a translator bound to a guild. */
const translator = (guildOrLang) => (key, vars) => t(guildOrLang, key, vars);

module.exports = { t, translator, languageOf, locales };
