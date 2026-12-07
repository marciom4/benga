'use strict';

const { PermissionFlagsBits } = require('discord.js');
const moderation = require('../../systems/moderation');
const { modResultEmbed } = require('../../utils/modReply');

module.exports = {
  name: 'timeout',
  description: 'Silencia (castigo) um membro por um tempo',
  descriptionEn: 'Times out a member',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ModerateMembers,
  botPermissions: [PermissionFlagsBits.ModerateMembers],
  aliases: ['mute'],
  options: [
    { name: 'usuario', type: 'user', description: 'Membro', descriptionEn: 'Member', required: true },
    { name: 'duracao', type: 'string', description: 'Duração (ex: 10m, 1h, 2d — máx. 28d)', descriptionEn: 'Duration (e.g. 10m, 1h, 2d)', required: true, maxLength: 20 },
    { name: 'motivo', type: 'string', description: 'Motivo', descriptionEn: 'Reason', maxLength: 500 },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    await ctx.defer();
    const result = await moderation.execute(ctx.guild, 'timeout', {
      userId: user.id,
      moderator: { id: ctx.user.id, tag: ctx.user.username },
      executorMember: ctx.member,
      reason: ctx.getString('motivo'),
      duration: ctx.getString('duracao'),
    });
    await ctx.reply({ embeds: [modResultEmbed(ctx, result, user, 'mod.done.timeout')] });
  },
};
