'use strict';

const { PermissionFlagsBits, ChannelType } = require('discord.js');
const logs = require('../../systems/logs');
const stats = require('../../services/statsService');
const { quick } = require('../../utils/messageBuilder');
const { discordTs } = require('../../utils/time');

async function setLock(ctx, locked) {
  const channel = ctx.getChannel('canal') || ctx.channel;
  const reason = ctx.getString('motivo');
  if (!channel.permissionOverwrites) return ctx.reply({ embeds: [quick.error(ctx.t('mod.error.invalidChannel'))] }, { ephemeral: true });
  await channel.permissionOverwrites.edit(ctx.guild.roles.everyone, {
    SendMessages: locked ? false : null,
    SendMessagesInThreads: locked ? false : null,
    CreatePublicThreads: locked ? false : null,
    AddReactions: locked ? false : null,
  }, { reason: `${ctx.user.username}: ${reason || '-'}` });

  stats.increment(ctx.guild.id, 'mod_actions');
  await logs.log(ctx.guild, 'moderation', {
    title: ctx.t(locked ? 'mod.log.title.lock' : 'mod.log.title.unlock'),
    actorId: ctx.user.id,
    summary: ctx.t(locked ? 'mod.locked' : 'mod.unlocked', { channel: `<#${channel.id}>` }),
    fields: [
      { name: ctx.t('mod.field.moderator'), value: `<@${ctx.user.id}>`, inline: true },
      { name: ctx.t('mod.field.channel'), value: `<#${channel.id}>`, inline: true },
      { name: ctx.t('mod.field.date'), value: discordTs(Date.now(), 'F'), inline: true },
      { name: ctx.t('mod.field.reason'), value: reason || ctx.t('mod.noReason') },
    ],
    data: { channel: channel.id, locked, reason },
  });
  const text = ctx.t(locked ? 'mod.locked' : 'mod.unlocked', { channel: `<#${channel.id}>` }) + (reason ? `\n**${ctx.t('mod.field.reason')}:** ${reason}` : '');
  return ctx.reply({ embeds: [locked ? quick.warning(text) : quick.success(text)] });
}

const options = [
  { name: 'canal', type: 'channel', description: 'Canal (padrão: atual)', descriptionEn: 'Channel (default: current)', channelTypes: [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildVoice] },
  { name: 'motivo', type: 'string', description: 'Motivo', descriptionEn: 'Reason', maxLength: 500 },
];

module.exports = {
  name: 'lock',
  description: 'Bloqueia o envio de mensagens em um canal',
  descriptionEn: 'Locks a channel',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ManageChannels,
  botPermissions: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles],
  options,
  setLock,
  execute: (ctx) => setLock(ctx, true),
};
