'use strict';

const { PermissionFlagsBits, ChannelType } = require('discord.js');
const logs = require('../../systems/logs');
const { quick } = require('../../utils/messageBuilder');
const { formatDuration, discordTs } = require('../../utils/time');
const { languageOf } = require('../../utils/i18n');

module.exports = {
  name: 'slowmode',
  description: 'Define o modo lento do canal (0 desativa)',
  descriptionEn: 'Sets channel slowmode (0 disables)',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ManageChannels,
  botPermissions: [PermissionFlagsBits.ManageChannels],
  options: [
    { name: 'segundos', type: 'integer', description: 'Intervalo em segundos (0-21600)', descriptionEn: 'Seconds (0-21600)', required: true, min: 0, max: 21600 },
    { name: 'canal', type: 'channel', description: 'Canal (padrão: atual)', descriptionEn: 'Channel', channelTypes: [ChannelType.GuildText, ChannelType.GuildForum, ChannelType.GuildVoice] },
  ],
  async execute(ctx) {
    const seconds = ctx.getInteger('segundos');
    const channel = ctx.getChannel('canal') || ctx.channel;
    if (typeof channel.setRateLimitPerUser !== 'function') return ctx.reply({ embeds: [quick.error(ctx.t('mod.error.invalidChannel'))] }, { ephemeral: true });
    await channel.setRateLimitPerUser(seconds, `Slowmode por ${ctx.user.username}`);
    const text = seconds ? ctx.t('mod.slowmodeOn', { channel: `<#${channel.id}>`, time: formatDuration(seconds * 1000, languageOf(ctx.guild.id)) }) : ctx.t('mod.slowmodeOff', { channel: `<#${channel.id}>` });
    await logs.log(ctx.guild, 'moderation', {
      title: ctx.t('mod.log.title.slowmode'),
      actorId: ctx.user.id,
      summary: text,
      fields: [
        { name: ctx.t('mod.field.moderator'), value: `<@${ctx.user.id}>`, inline: true },
        { name: ctx.t('mod.field.date'), value: discordTs(Date.now(), 'F'), inline: true },
      ],
      data: { channel: channel.id, seconds },
    });
    await ctx.reply({ embeds: [quick.success(text)] });
  },
};
