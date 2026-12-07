'use strict';

const { PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { warnings } = require('../../database/repositories/moderation');
const { discordTs } = require('../../utils/time');
const { COLORS } = require('../../config/constants');

module.exports = {
  name: 'warnings',
  description: 'Lista as advertências ativas de um membro',
  descriptionEn: 'Lists active warnings of a member',
  module: 'moderation',
  userPermission: PermissionFlagsBits.ModerateMembers,
  aliases: ['warns'],
  options: [
    { name: 'usuario', type: 'user', description: 'Membro', descriptionEn: 'Member', required: true },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    const list = warnings.active(ctx.guild.id, user.id);
    const embed = new EmbedBuilder()
      .setColor(list.length ? COLORS.warning : COLORS.success)
      .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
      .setTitle(ctx.t('mod.warnings.title', { count: list.length }));
    if (!list.length) embed.setDescription(ctx.t('mod.warnings.none'));
    else {
      embed.setDescription(list.slice(0, 20).map((w) => `**ID ${w.id}** • ${discordTs(w.created_at, 'R')} • <@${w.moderator_id}>\n> ${(w.reason || ctx.t('mod.noReason')).slice(0, 180)}`).join('\n\n'));
      if (list.length > 20) embed.setFooter({ text: ctx.t('mod.warnings.more', { count: list.length - 20 }) });
    }
    await ctx.reply({ embeds: [embed] }, { ephemeral: true });
  },
};
