'use strict';

const { PermissionFlagsBits } = require('discord.js');
const moderation = require('../../systems/moderation');
const { modResultEmbed } = require('../../utils/modReply');

module.exports = {
  name: 'unban',
  description: 'Remove o banimento de um usuário',
  descriptionEn: 'Unbans a user',
  module: 'moderation',
  userPermission: PermissionFlagsBits.BanMembers,
  botPermissions: [PermissionFlagsBits.BanMembers],
  options: [
    { name: 'id', type: 'string', description: 'ID do usuário banido', descriptionEn: 'Banned user ID', required: true, maxLength: 25 },
    { name: 'motivo', type: 'string', description: 'Motivo', descriptionEn: 'Reason', maxLength: 500 },
  ],
  async execute(ctx) {
    const id = (ctx.getString('id') || '').replace(/\D/g, '');
    if (!/^\d{15,25}$/.test(id)) return ctx.reply({ content: `❌ ${ctx.t('mod.error.invalidId')}` }, { ephemeral: true });
    await ctx.defer();
    const result = await moderation.execute(ctx.guild, 'unban', {
      userId: id,
      moderator: { id: ctx.user.id, tag: ctx.user.username },
      executorMember: ctx.member,
      reason: ctx.getString('motivo'),
    });
    const user = await ctx.client.users.fetch(id);
    await ctx.reply({ embeds: [modResultEmbed(ctx, result, user, 'mod.done.unban')] });
  },
};
