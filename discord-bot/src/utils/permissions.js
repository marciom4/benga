'use strict';

const { PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');

/** True if the member is an admin by Discord permission or by a configured admin role. */
function isAdmin(member) {
  if (!member) return false;
  if (member.guild.ownerId === member.id) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const { adminRoles } = settings.get(member.guild.id, 'general');
  return adminRoles.some((r) => member.roles.cache.has(r));
}

/** True if the member has the given Discord permission OR a configured moderator/admin role. */
function hasModPermission(member, flag) {
  if (!member) return false;
  if (isAdmin(member)) return true;
  if (flag && member.permissions.has(flag)) return true;
  const { modRoles } = settings.get(member.guild.id, 'general');
  return modRoles.some((r) => member.roles.cache.has(r));
}

/** True if the member has at least one of the given roles (or is admin). */
function hasAnyRole(member, roleIds = [], fallbackFlag = null) {
  if (!member) return false;
  if (isAdmin(member)) return true;
  if (fallbackFlag && member.permissions.has(fallbackFlag)) return true;
  return roleIds.some((r) => member.roles.cache.has(r));
}

/**
 * Checks whether `executor` (and the bot) can act on `target` according to role hierarchy.
 * Returns null when allowed or a translation key describing why not.
 */
function checkHierarchy(executor, target) {
  const guild = target.guild;
  const me = guild.members.me;
  if (target.id === guild.ownerId) return 'mod.error.owner';
  if (executor && target.id === executor.id) return 'mod.error.self';
  if (target.id === me.id) return 'mod.error.bot';
  if (executor && executor.id !== guild.ownerId && executor.roles.highest.comparePositionTo(target.roles.highest) <= 0) return 'mod.error.hierarchy';
  if (me.roles.highest.comparePositionTo(target.roles.highest) <= 0) return 'mod.error.botHierarchy';
  return null;
}

/** Returns roles the bot cannot manage among the given IDs. */
function unmanageableRoles(guild, roleIds) {
  const me = guild.members.me;
  return roleIds.filter((id) => {
    const role = guild.roles.cache.get(id);
    return !role || role.managed || me.roles.highest.comparePositionTo(role) <= 0;
  });
}

module.exports = { isAdmin, hasModPermission, hasAnyRole, checkHierarchy, unmanageableRoles };
