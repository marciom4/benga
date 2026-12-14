'use strict';

const { Events, AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const logs = require('../systems/logs');
const welcome = require('../systems/welcome');
const moderation = require('../systems/moderation');
const stats = require('../services/statsService');
const bus = require('../services/eventBus');
const { t } = require('../utils/i18n');
const { discordTs } = require('../utils/time');

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(member) {
    const { guild } = member;
    stats.increment(guild.id, 'leaves');
    bus.realtime(guild.id, 'member:leave', { user: member.user.username, memberCount: guild.memberCount });

    try { require('../systems/invites').onLeave(member); } catch { /* ignora */ }
    require('../systems/antinuke').record(guild, 'kick', member.id, member.user.username).catch(() => null);
    // Detect kicks performed directly in Discord (not via the bot).
    if (guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
      const audit = await guild.fetchAuditLogs({ type: AuditLogEvent.MemberKick, limit: 5 }).catch(() => null);
      const entry = audit?.entries.find((e) => e.target?.id === member.id && Date.now() - e.createdTimestamp < 10_000);
      if (entry && entry.executor?.id !== guild.client.user.id) {
        await moderation.recordExternal(guild, 'kick', { user: member.user, executor: entry.executor, reason: entry.reason });
      }
    }

    const roles = member.roles?.cache?.filter((r) => r.id !== guild.id).map((r) => `<@&${r.id}>`) || [];
    await Promise.allSettled([
      welcome.onLeave(member),
      logs.log(guild, 'memberLeave', {
        title: t(guild.id, 'logs.memberLeave'),
        actorId: member.id,
        summary: `${member.user.username} (${member.id})`,
        thumbnail: member.user.displayAvatarURL(),
        fields: [
          { name: t(guild.id, 'mod.field.user'), value: `<@${member.id}>`, inline: true },
          { name: t(guild.id, 'info.joined'), value: member.joinedTimestamp ? discordTs(member.joinedTimestamp, 'R') : '—', inline: true },
          { name: t(guild.id, 'info.members'), value: String(guild.memberCount), inline: true },
          ...(roles.length ? [{ name: t(guild.id, 'info.roles', { count: roles.length }), value: roles.slice(0, 30).join(' ') }] : []),
        ],
      }),
    ]);
  },
};
