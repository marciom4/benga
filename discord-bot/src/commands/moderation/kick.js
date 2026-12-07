'use strict';

const { PermissionFlagsBits } = require('discord.js');
const moderation = require('../../systems/moderation');
const { modResultEmbed } = require('../../utils/modReply');

module.exports = {
  name: 'kick',
  description: 'Expulsa um membro do servidor',
  descriptionEn: 'Kicks a member',
  module: 'moderation',
  userPermission: PermissionFlagsBits.KickMembers,
  botPermissions: [PermissionFlagsBits.KickMembers],
  options: [
    { name: 'usuario', type: 'user', description: 'Membro a ser expulso', descriptionEn: 'Member to kick', required: true },
    { name: 'motivo', type: 'string', description: 'Motivo da expulsão', descriptionEn: 'Reason', maxLength: 500 },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    await ctx.defer();
    const result = await moderation.execute(ctx.guild, 'kick', {
      userId: user.id,
      moderator: { id: ctx.user.id, tag: ctx.user.username },
      executorMember: ctx.member,
      reason: ctx.getString('motivo'),
    });
    await ctx.reply({ embeds: [modResultEmbed(ctx, result, user, 'mod.done.kick')] });
  },
};
