'use strict';

const { PermissionFlagsBits } = require('discord.js');
const { DASHBOARD_MODULES } = require('../config/constants');
const { dashboardPermissions } = require('../database/repositories/guilds');
const settings = require('./settingsService');

const ALL_MODULES = Object.keys(DASHBOARD_MODULES);

/**
 * Computes what a user can do in a guild's dashboard. The check is always done
 * live against Discord through the bot — the OAuth guild list is never trusted for authorization.
 * @returns {Promise<null | { full: boolean, modules: string[], member }>}
 */
async function getAccess(client, guildId, userId) {
  const guild = require('../bot/registry').findGuild(guildId) || client?.guilds.cache.get(guildId);
  if (!guild) return null;
  // Dono com usuário e senha: acesso total a todos os servidores dos bots.
  if (userId === 'admin') return { full: true, modules: ALL_MODULES, member: guild.members.me, admin: true };
  const access = await baseAccess(client, guild, userId);
  if (!access) return null;
  // Recursos que o cliente comprou: o resto some do painel (o dono do bot vê tudo).
  const allowed = require('./plans').allowedPages(guildId);
  if (!allowed || access.client === undefined && await isBotOwner(client, userId)) return access;
  return { ...access, modules: access.modules.filter((m) => allowed.has(m)) };
}

const isBotOwner = (client, userId) => require('./ownerService').isOwner(require('../bot/registry').primary() || client, userId).catch(() => false);

async function baseAccess(client, guild, userId) {
  const guildId = guild.id;
  // Cliente (login por usuário e senha): administra os servidores do bot que comprou.
  const clientId = String(userId || '').match(/^client:(\d+)$/)?.[1];
  if (clientId) {
    if (!require('./clientAccounts').canManageGuild(Number(clientId), guildId)) return null;
    return { full: true, modules: ALL_MODULES, member: guild.members.me, client: true };
  }
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return null;

  const { adminRoles } = settings.get(guildId, 'general');
  const full = guild.ownerId === userId
    || member.permissions.has(PermissionFlagsBits.Administrator)
    || member.permissions.has(PermissionFlagsBits.ManageGuild)
    || adminRoles.some((r) => member.roles.cache.has(r));
  if (full) return { full: true, modules: ALL_MODULES, member };

  const granted = new Set();
  for (const entry of dashboardPermissions.list(guildId)) {
    if (member.roles.cache.has(entry.role_id)) entry.modules.forEach((m) => granted.add(m));
  }
  granted.delete('permissions'); // only full administrators manage panel permissions
  if (!granted.size) return null;
  granted.add('overview');
  return { full: false, modules: ALL_MODULES.filter((m) => granted.has(m)), member };
}

module.exports = { getAccess, ALL_MODULES };
