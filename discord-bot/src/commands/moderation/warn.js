'use strict';

const { PermissionFlagsBits } = require('discord.js');
const moderation = require('../../systems/moderation');
const { modResultEmbed } = require('../../utils/modReply');

module.exports = {
  name: 'warn',
  description: 'Aplica uma advertência a um membro',
  descriptionEn: 'Warns a member',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ModerateMembers,
  options: [
    { name: 'usuario', type: 'user', description: 'Membro', descriptionEn: 'Member', required: true },
    { name: 'motivo', type: 'string', description: 'Motivo da advertência', descriptionEn: 'Reason', maxLength: 500 },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    await ctx.defer();
    const result = await moderation.execute(ctx.guild, 'warn', {
      userId: user.id,
      moderator: { id: ctx.user.id, tag: ctx.user.username },
      executorMember: ctx.member,
      reason: ctx.getString('motivo'),
    });
    await ctx.reply({ embeds: [modResultEmbed(ctx, result, user, 'mod.done.warn')] });
  },
};
