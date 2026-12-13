'use strict';

const { getAccess } = require('../../services/accessService');
const { securityEvent } = require('../../services/securityLog');
const { viewerId } = require('./auth');

/**
 * Loads req.guild and req.access for /guilds/:guildId routes after verifying,
 * live through the bot, that the logged user may manage this guild.
 */
function loadGuild(client) {
  return async (req, res, next) => {
    try {
      const { guildId } = req.params;
      if (!/^\d{15,25}$/.test(guildId)) return res.status(400).json({ error: 'ID de servidor inválido.' });
      const guild = require('../../bot/registry').findGuild(guildId) || client?.guilds.cache.get(guildId);
      if (!guild) return res.status(404).json({ error: 'O bot não está neste servidor.' });
      const access = await getAccess(client, guildId, viewerId(req));
      if (!access) {
        securityEvent('forbidden_guild', req, { guildId });
        return res.status(403).json({ error: 'Você não tem permissão para gerenciar este servidor.' });
      }
      req.guild = guild;
      req.access = access;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/** Requires access to a dashboard module (see DASHBOARD_MODULES). */
const requireModule = (module) => (req, res, next) => {
  if (req.access?.modules.includes(module)) return next();
  securityEvent('forbidden_module', req, { guildId: req.params.guildId, module });
  return res.status(403).json({ error: 'Você não tem acesso a este módulo do painel.' });
};

/** Requires full administrator access to the guild. */
const requireFull = (req, res, next) => {
  if (req.access?.full) return next();
  securityEvent('forbidden_full', req, { guildId: req.params.guildId, path: req.originalUrl });
  return res.status(403).json({ error: 'Apenas administradores do servidor podem fazer isso.' });
};

module.exports = { loadGuild, requireModule, requireFull };
