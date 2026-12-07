'use strict';

const { PermissionFlagsBits } = require('discord.js');
const logs = require('../../systems/logs');
const stats = require('../../services/statsService');
const { quick } = require('../../utils/messageBuilder');
const { discordTs } = require('../../utils/time');

const FOURTEEN_DAYS = 14 * 86_400_000 - 60_000;

module.exports = {
  name: 'clear',
  description: 'Apaga mensagens do canal (até 100, com menos de 14 dias)',
  descriptionEn: 'Bulk deletes messages',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ManageMessages,
  botPermissions: [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ReadMessageHistory],
  aliases: ['purge', 'limpar'],
  cooldown: 5,
  options: [
    { name: 'quantidade', type: 'integer', description: 'Quantidade de mensagens (1-100)', descriptionEn: 'Amount (1-100)', required: true, min: 1, max: 100 },
    { name: 'usuario', type: 'user', description: 'Apagar apenas mensagens deste usuário', descriptionEn: 'Only messages from this user' },
  ],
  async execute(ctx) {
    const amount = ctx.getInteger('quantidade');
    const target = ctx.getUser('usuario');
    await ctx.defer(true);
    if (!ctx.isSlash) await ctx.message.delete().catch(() => null);

    const fetched = await ctx.channel.messages.fetch({ limit: 100 });
    const cutoff = Date.now() - FOURTEEN_DAYS;
    const toDelete = [...fetched.values()]
      .filter((m) => m.createdTimestamp > cutoff && !m.pinned && (!target || m.author.id === target.id))
      .slice(0, amount);
    const deleted = toDelete.length ? await ctx.channel.bulkDelete(toDelete, true) : new Map();

    stats.increment(ctx.guild.id, 'mod_actions');
    await logs.log(ctx.guild, 'moderation', {
      title: ctx.t('mod.log.title.clear'),
      actorId: ctx.user.id,
      summary: ctx.t('mod.cleared', { count: deleted.size, channel: `<#${ctx.channel.id}>` }),
      fields: [
        { name: ctx.t('mod.field.moderator'), value: `<@${ctx.user.id}>`, inline: true },
        { name: ctx.t('mod.field.channel'), value: `<#${ctx.channel.id}>`, inline: true },
        { name: ctx.t('mod.field.date'), value: discordTs(Date.now(), 'F'), inline: true },
        ...(target ? [{ name: ctx.t('mod.field.user'), value: `<@${target.id}>`, inline: true }] : []),
      ],
      data: { count: deleted.size, channel: ctx.channel.id },
    });

    const reply = await ctx.reply({ embeds: [quick.success(ctx.t('mod.cleared', { count: deleted.size, channel: `<#${ctx.channel.id}>` }))] }, { ephemeral: true });
    if (!ctx.isSlash) setTimeout(() => reply.delete().catch(() => null), 5000);
  },
};
