'use strict';

const { Events } = require('discord.js');
const logs = require('../systems/logs');
const settings = require('../services/settingsService');
const { t } = require('../utils/i18n');

module.exports = {
  name: Events.MessageUpdate,
  async execute(before, after) {
    if (!after.guild || before.partial || after.partial) return;
    if (before.content === after.content) return; // embed resolution, pins, etc.
    const cfg = settings.get(after.guild.id, 'logs');
    if (cfg.ignoredChannels.includes(after.channelId)) return;
    if (after.author?.bot && cfg.ignoreBots) return;
    return logs.log(after.guild, 'messageUpdate', {
      title: t(after.guild.id, 'logs.messageUpdate'),
      actorId: after.author.id,
      summary: `${after.author.username} • <#${after.channelId}> • [${t(after.guild.id, 'logs.jump')}](${after.url})`,
      fields: [
        { name: t(after.guild.id, 'logs.field.before'), value: before.content?.slice(0, 1024) || '—' },
        { name: t(after.guild.id, 'logs.field.after'), value: after.content?.slice(0, 1024) || '—' },
      ],
      data: { channel: after.channelId, before: before.content?.slice(0, 2000), after: after.content?.slice(0, 2000) },
    });
  },
};
