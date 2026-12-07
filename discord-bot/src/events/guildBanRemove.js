'use strict';

const { Events, AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const moderation = require('../systems/moderation');

module.exports = {
  name: Events.GuildBanRemove,
  async execute(ban) {
    const { guild, user } = ban;
    if (!guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) return;
    await new Promise((r) => setTimeout(r, 1500));
    const audit = await guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanRemove, limit: 5 }).catch(() => null);
    const entry = audit?.entries.find((e) => e.target?.id === user.id);
    if (entry?.executor?.id === guild.client.user.id) return;
    await moderation.recordExternal(guild, 'unban', { user, executor: entry?.executor, reason: entry?.reason });
  },
};
