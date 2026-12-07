'use strict';

const { PermissionFlagsBits } = require('discord.js');
const moderation = require('../../systems/moderation');
const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'unwarn',
  description: 'Remove uma advertência pelo ID (veja /warnings)',
  descriptionEn: 'Removes a warning by ID',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ModerateMembers,
  options: [
    { name: 'id', type: 'integer', description: 'ID da advertência', descriptionEn: 'Warning ID', required: true, min: 1 },
  ],
  async execute(ctx) {
    const warning = moderation.removeWarning(ctx.guild, ctx.getInteger('id'), { id: ctx.user.id, tag: ctx.user.username });
    await ctx.reply({ embeds: [quick.success(ctx.t('mod.warningRemoved', { id: warning.id, user: `<@${warning.user_id}>` }))] });
  },
};
