'use strict';

const { Events, AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const logs = require('../systems/logs');
const { t } = require('../utils/i18n');

module.exports = {
  name: Events.ChannelCreate,
  async execute(channel) {
    if (channel.guild) require('../systems/antinuke').record(channel.guild, 'channelCreate', channel.id, `#${channel.name}`).catch(() => null);
    if (!channel.guild) return;
    let executor = null;
    if (channel.guild.members.me.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
      const audit = await channel.guild.fetchAuditLogs({ type: AuditLogEvent.ChannelCreate, limit: 3 }).catch(() => null);
      executor = audit?.entries.find((e) => e.target?.id === channel.id)?.executor || null;
    }
    return logs.log(channel.guild, 'channelCreate', {
      title: t(channel.guild.id, 'logs.channelCreate'),
      actorId: executor?.id,
      targetId: channel.id,
      summary: `#${channel.name} (${channel.id})`,
      fields: [
        { name: t(channel.guild.id, 'mod.field.channel'), value: `<#${channel.id}>`, inline: true },
        { name: t(channel.guild.id, 'logs.field.type'), value: String(channel.type), inline: true },
        ...(executor ? [{ name: t(channel.guild.id, 'logs.field.by'), value: `<@${executor.id}>`, inline: true }] : []),
      ],
      data: { name: channel.name, type: channel.type },
    });
  },
};
