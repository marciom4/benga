'use strict';

const { Events, AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const logs = require('../systems/logs');
const { t } = require('../utils/i18n');

async function findExecutor(guild, type, targetId) {
  if (!guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) return null;
  const audit = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
  const entry = audit?.entries.find((e) => e.target?.id === targetId && Date.now() - e.createdTimestamp < 10_000);
  return entry?.executor || null;
}

module.exports = {
  name: Events.GuildMemberUpdate,
  async execute(before, after) {
    if (before.partial) return;
    const { guild } = after;

    const added = after.roles.cache.filter((r) => !before.roles.cache.has(r.id));
    const removed = before.roles.cache.filter((r) => !after.roles.cache.has(r.id));
    if (added.size) require('../systems/antinuke').onMemberRolesAdded(after, added).catch(() => null);
    if (added.size || removed.size) {
      const executor = await findExecutor(guild, AuditLogEvent.MemberRoleUpdate, after.id);
      await logs.log(guild, 'memberRoles', {
        title: t(guild.id, 'logs.memberRoles'),
        actorId: executor?.id,
        targetId: after.id,
        summary: `${after.user.username} (${after.id})`,
        fields: [
          { name: t(guild.id, 'mod.field.user'), value: `<@${after.id}>`, inline: true },
          ...(executor ? [{ name: t(guild.id, 'logs.field.by'), value: `<@${executor.id}>`, inline: true }] : []),
          ...(added.size ? [{ name: t(guild.id, 'logs.field.rolesAdded'), value: added.map((r) => `<@&${r.id}>`).join(' ') }] : []),
          ...(removed.size ? [{ name: t(guild.id, 'logs.field.rolesRemoved'), value: removed.map((r) => `<@&${r.id}>`).join(' ') }] : []),
        ],
        data: { added: added.map((r) => r.name), removed: removed.map((r) => r.name) },
      });
    }

    if (before.nickname !== after.nickname) {
      const executor = await findExecutor(guild, AuditLogEvent.MemberUpdate, after.id);
      await logs.log(guild, 'memberNickname', {
        title: t(guild.id, 'logs.memberNickname'),
        actorId: executor?.id,
        targetId: after.id,
        summary: `${after.user.username}: ${before.nickname || '—'} → ${after.nickname || '—'}`,
        fields: [
          { name: t(guild.id, 'mod.field.user'), value: `<@${after.id}>`, inline: true },
          ...(executor ? [{ name: t(guild.id, 'logs.field.by'), value: `<@${executor.id}>`, inline: true }] : []),
          { name: t(guild.id, 'logs.field.before'), value: before.nickname || '—', inline: true },
          { name: t(guild.id, 'logs.field.after'), value: after.nickname || '—', inline: true },
        ],
        data: { before: before.nickname, after: after.nickname },
      });
    }
  },
};
