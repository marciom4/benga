'use strict';

const { Events, AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const logs = require('../systems/logs');
const tickets = require('../systems/tickets');
const { t } = require('../utils/i18n');

module.exports = {
  name: Events.ChannelDelete,
  async execute(channel) {
    if (!channel.guild) return;
    await tickets.onChannelDeleted(channel);
    require('../systems/antinuke').record(channel.guild, 'channelDelete', channel.id, `#${channel.name}`).catch(() => null);
    let executor = null;
    if (channel.guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
      const audit = await channel.guild.fetchAuditLogs({ type: AuditLogEvent.ChannelDelete, limit: 3 }).catch(() => null);
      executor = audit?.entries.find((e) => e.target?.id === channel.id)?.executor || null;
    }
    return logs.log(channel.guild, 'channelDelete', {
      title: t(channel.guild.id, 'logs.channelDelete'),
      actorId: executor?.id,
      targetId: channel.id,
      summary: `#${channel.name} (${channel.id})`,
      fields: [
        { name: t(channel.guild.id, 'logs.field.name'), value: `#${channel.name}`, inline: true },
        { name: t(channel.guild.id, 'logs.field.type'), value: String(channel.type), inline: true },
        ...(executor ? [{ name: t(channel.guild.id, 'logs.field.by'), value: `<@${executor.id}>`, inline: true }] : []),
      ],
      data: { name: channel.name, type: channel.type },
    });
  },
};
