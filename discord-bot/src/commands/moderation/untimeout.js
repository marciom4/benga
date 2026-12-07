'use strict';

const { PermissionFlagsBits } = require('discord.js');
const moderation = require('../../systems/moderation');
const { modResultEmbed } = require('../../utils/modReply');

module.exports = {
  name: 'untimeout',
  description: 'Remove o castigo de um membro',
  descriptionEn: 'Removes a timeout',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ModerateMembers,
  botPermissions: [PermissionFlagsBits.ModerateMembers],
  aliases: ['unmute'],
  options: [
    { name: 'usuario', type: 'user', description: 'Membro', descriptionEn: 'Member', required: true },
    { name: 'motivo', type: 'string', description: 'Motivo', descriptionEn: 'Reason', maxLength: 500 },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    await ctx.defer();
    const result = await moderation.execute(ctx.guild, 'untimeout', {
      userId: user.id,
      moderator: { id: ctx.user.id, tag: ctx.user.username },
      executorMember: ctx.member,
      reason: ctx.getString('motivo'),
    });
    await ctx.reply({ embeds: [modResultEmbed(ctx, result, user, 'mod.done.untimeout')] });
  },
};
