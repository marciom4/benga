'use strict';

const { EmbedBuilder, ChannelType } = require('discord.js');
const { discordTs } = require('../../utils/time');

module.exports = {
  name: 'serverinfo',
  description: 'Mostra informações sobre o servidor',
  descriptionEn: 'Shows server information',
  aliases: ['si', 'server'],
  options: [],
  async execute(ctx) {
    const g = ctx.guild;
    const owner = await g.fetchOwner().catch(() => null);
    const channels = g.channels.cache;
    const count = (type) => channels.filter((c) => c.type === type).size;
    const embed = new EmbedBuilder()
      .setColor(0x6d5cff)
      .setTitle(g.name)
      .setThumbnail(g.iconURL({ size: 256 }))
      .addFields(
        { name: ctx.t('info.id'), value: `\`${g.id}\``, inline: true },
        { name: ctx.t('info.owner'), value: owner ? `<@${owner.id}>` : '—', inline: true },
        { name: ctx.t('info.created'), value: `${discordTs(g.createdTimestamp, 'D')} (${discordTs(g.createdTimestamp, 'R')})`, inline: true },
        { name: ctx.t('info.members'), value: String(g.memberCount), inline: true },
        { name: ctx.t('info.channels'), value: ctx.t('info.channelsValue', { text: count(ChannelType.GuildText), voice: count(ChannelType.GuildVoice), categories: count(ChannelType.GuildCategory) }), inline: true },
        { name: ctx.t('info.rolesCount'), value: String(g.roles.cache.size - 1), inline: true },
        { name: ctx.t('info.boosts'), value: ctx.t('info.boostsValue', { count: g.premiumSubscriptionCount || 0, tier: g.premiumTier }), inline: true },
        { name: ctx.t('info.emojis'), value: String(g.emojis.cache.size), inline: true },
        { name: ctx.t('info.verification'), value: String(g.verificationLevel), inline: true },
      );
    if (g.description) embed.setDescription(g.description);
    if (g.bannerURL()) embed.setImage(g.bannerURL({ size: 512 }));
    await ctx.reply({ embeds: [embed] });
  },
};
