'use strict';

const { Events } = require('discord.js');
const logs = require('../systems/logs');
const settings = require('../services/settingsService');
const { t } = require('../utils/i18n');

module.exports = {
  name: Events.MessageDelete,
  async execute(message) {
    if (!message.guild) return;
    const cfg = settings.get(message.guild.id, 'logs');
    if (cfg.ignoredChannels.includes(message.channelId)) return;
    if (message.partial) {
      // Content is unknown when the message was not cached.
      return logs.log(message.guild, 'messageDelete', {
        title: t(message.guild.id, 'logs.messageDelete'),
        summary: t(message.guild.id, 'logs.uncached', { channel: `<#${message.channelId}>` }),
        data: { channel: message.channelId, messageId: message.id },
      });
    }
    if (message.author?.bot && cfg.ignoreBots) return;
    const attachments = [...message.attachments.values()].map((a) => a.name);
    return logs.log(message.guild, 'messageDelete', {
      title: t(message.guild.id, 'logs.messageDelete'),
      actorId: message.author?.id,
      summary: `${message.author?.username || '?'} • <#${message.channelId}>`,
      fields: [
        { name: t(message.guild.id, 'mod.field.user'), value: `<@${message.author?.id}>`, inline: true },
        { name: t(message.guild.id, 'mod.field.channel'), value: `<#${message.channelId}>`, inline: true },
        { name: t(message.guild.id, 'logs.field.content'), value: message.content ? message.content.slice(0, 1024) : '—' },
        ...(attachments.length ? [{ name: t(message.guild.id, 'logs.field.attachments'), value: attachments.join(', ').slice(0, 1024) }] : []),
      ],
      data: { channel: message.channelId, content: message.content?.slice(0, 2000), attachments },
    });
  },
};
