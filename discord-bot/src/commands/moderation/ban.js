'use strict';

const { PermissionFlagsBits } = require('discord.js');
const moderation = require('../../systems/moderation');
const { modResultEmbed } = require('../../utils/modReply');

module.exports = {
  name: 'ban',
  description: 'Bane um usuário do servidor',
  descriptionEn: 'Bans a user from the server',
  module: 'moderation',
  userPermission: PermissionFlagsBits.BanMembers,
  botPermissions: [PermissionFlagsBits.BanMembers],
  options: [
    { name: 'usuario', type: 'user', description: 'Usuário a ser banido', descriptionEn: 'User to ban', required: true },
    { name: 'motivo', type: 'string', description: 'Motivo do banimento', descriptionEn: 'Reason', maxLength: 500 },
    { name: 'apagar_dias', type: 'integer', description: 'Apagar mensagens dos últimos X dias (0-7)', descriptionEn: 'Delete messages from the last X days', min: 0, max: 7 },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    await ctx.defer();
    const result = await moderation.execute(ctx.guild, 'ban', {
      userId: user.id,
      moderator: { id: ctx.user.id, tag: ctx.user.username },
      executorMember: ctx.member,
      reason: ctx.getString('motivo'),
      deleteDays: ctx.getInteger('apagar_dias') || 0,
    });
    await ctx.reply({ embeds: [modResultEmbed(ctx, result, user, 'mod.done.ban')] });
  },
};
