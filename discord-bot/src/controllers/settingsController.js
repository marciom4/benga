'use strict';

const settings = require('../services/settingsService');
const { HttpError } = require('../utils/httpError');

/** Which dashboard module grants access to each settings module. */
const MODULE_ACCESS = {
  general: 'settings',
  modules: 'settings',
  welcome: 'settings',
  messages: 'settings',
  autoroles: 'roles',
  logs: 'logs',
  moderation: 'moderation',
  tickets: 'tickets',
  registration: 'registration',
  suggestions: 'suggestions',
  ai: 'ai',
  automod: 'protection',
  antiraid: 'protection',
  antinuke: 'protection',
  verification: 'protection',
  levels: 'levels',
  giveaways: 'giveaways',
  tempVoice: 'voice',
  counters: 'voice',
  invites: 'activity',
  starboard: 'community',
  birthdays: 'community',
  economy: 'community',
  voiceStay: 'voice',
  whitelist: 'whitelist',
  fivem: 'fivem',
  farm: 'farm',
  actions: 'actions',
  chest: 'chest',
  sales: 'sales',
  store: 'store',
  polls: 'polls',
  events: 'events',
  teams: 'teams',
  reviews: 'reviews',
  reports: 'reports',
};

function getAll(req, res) {
  const out = {};
  for (const [module, access] of Object.entries(MODULE_ACCESS)) {
    if (req.access.modules.includes(access)) out[module] = settings.get(req.guild.id, module);
  }
  res.json(out);
}

function getOne(req, res) {
  const { module } = req.params;
  const access = MODULE_ACCESS[module];
  if (!access) throw new HttpError(404, 'Módulo desconhecido.');
  if (!req.access.modules.includes(access)) throw new HttpError(403, 'Você não tem acesso a este módulo.');
  res.json(settings.get(req.guild.id, module));
}

function update(req, res) {
  const { module } = req.params;
  const access = MODULE_ACCESS[module];
  if (!access) throw new HttpError(404, 'Módulo desconhecido.');
  if (!req.access.modules.includes(access)) throw new HttpError(403, 'Você não tem acesso a este módulo.');
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new HttpError(400, 'Corpo da requisição inválido.');

  // Privilege escalation guard: only full admins may change administrative roles.
  if (module === 'general' && !req.access.full) {
    const current = settings.get(req.guild.id, 'general');
    for (const key of ['adminRoles', 'modRoles']) {
      if (key in req.body && JSON.stringify(req.body[key]) !== JSON.stringify(current[key])) {
        throw new HttpError(403, 'Apenas administradores podem alterar cargos administrativos.');
      }
    }
  }
  // Internal bookkeeping fields cannot be changed from the dashboard.
  const body = { ...req.body };
  delete body.panelMessageId;
  delete body.lastPeriodStart;
  try {
    const { data, changes } = settings.update(req.guild.id, module, body, req.actor);
    // Vitrine da loja acompanha os produtos salvos (preço, estoque, produto novo ou removido).
    if (module === 'store' && changes.length) require('../systems/store').refreshPanel(req.guild).catch(() => null);
    res.json({ data, changed: changes.map((c) => c.key) });
  } catch (err) {
    if (err.name === 'ZodError') {
      const issue = err.issues[0];
      throw new HttpError(400, `${issue.path.join('.')}: ${issue.message}`, err.issues);
    }
    throw err;
  }
}

module.exports = { getAll, getOne, update, MODULE_ACCESS };
