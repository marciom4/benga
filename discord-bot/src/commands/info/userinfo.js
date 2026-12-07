'use strict';

const { EmbedBuilder } = require('discord.js');
const { warnings, cases } = require('../../database/repositories/moderation');
const { discordTs } = require('../../utils/time');
const { hasModPermission } = require('../../utils/permissions');

module.exports = {
  name: 'userinfo',
  description: 'Mostra informações sobre um usuário',
  descriptionEn: 'Shows information about a user',
  aliases: ['ui', 'user'],
  options: [{ name: 'usuario', type: 'user', description: 'Usuário (padrão: você)', descriptionEn: 'User (default: you)' }],
  async execute(ctx) {
    const user = await (ctx.getUser('usuario') || ctx.user).fetch(true).catch(() => ctx.getUser('usuario') || ctx.user);
    const member = ctx.getMember('usuario') || (user.id === ctx.user.id ? ctx.member : await ctx.guild.members.fetch(user.id).catch(() => null));
    const embed = new EmbedBuilder()
      .setColor(member?.displayColor || user.accentColor || 0x6d5cff)
      .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
      .setThumbnail(user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: ctx.t('info.id'), value: `\`${user.id}\``, inline: true },
        { name: ctx.t('info.displayName'), value: user.globalName || user.username, inline: true },
        { name: ctx.t('info.bot'), value: user.bot ? ctx.t('common.yes') : ctx.t('common.no'), inline: true },
        { name: ctx.t('info.created'), value: `${discordTs(user.createdTimestamp, 'D')} (${discordTs(user.createdTimestamp, 'R')})`, inline: true },
      );
    if (member) {
      const roles = member.roles.cache.filter((r) => r.id !== ctx.guild.id).sort((a, b) => b.position - a.position);
      embed.addFields(
        { name: ctx.t('info.joined'), value: `${discordTs(member.joinedTimestamp, 'D')} (${discordTs(member.joinedTimestamp, 'R')})`, inline: true },
        { name: ctx.t('info.nickname'), value: member.nickname || '—', inline: true },
        { name: ctx.t('info.roles', { count: roles.size }), value: roles.size ? roles.first(20).map((r) => `<@&${r.id}>`).join(' ') : '—' },
      );
      if (member.isCommunicationDisabled()) embed.addFields({ name: ctx.t('info.timeout'), value: discordTs(member.communicationDisabledUntilTimestamp, 'R'), inline: true });
      if (member.premiumSinceTimestamp) embed.addFields({ name: ctx.t('info.booster'), value: discordTs(member.premiumSinceTimestamp, 'R'), inline: true });
    } else {
      embed.setFooter({ text: ctx.t('info.notMember') });
    }
    if (hasModPermission(ctx.member, null)) {
      const activeWarns = warnings.countActive(ctx.guild.id, user.id);
      const totalCases = cases.list(ctx.guild.id, { userId: user.id, limit: 1 }).total;
      embed.addFields({ name: ctx.t('info.moderation'), value: ctx.t('info.moderationValue', { warns: activeWarns, cases: totalCases }) });
    }
    if (user.bannerURL()) embed.setImage(user.bannerURL({ size: 512 }));
    await ctx.reply({ embeds: [embed] });
  },
};
