'use strict';

const { Events, AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const moderation = require('../systems/moderation');

module.exports = {
  name: Events.GuildBanAdd,
  async execute(ban) {
    const { guild, user } = ban;
    require('../systems/antinuke').record(guild, 'ban', user.id, user.username).catch(() => null);
    if (!guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) return;
    // Small delay so the audit log entry exists.
    await new Promise((r) => setTimeout(r, 1500));
    const audit = await guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 5 }).catch(() => null);
    const entry = audit?.entries.find((e) => e.target?.id === user.id);
    if (entry?.executor?.id === guild.client.user.id) return; // already recorded by the bot
    await moderation.recordExternal(guild, 'ban', { user, executor: entry?.executor, reason: entry?.reason || ban.reason });
  },
};
