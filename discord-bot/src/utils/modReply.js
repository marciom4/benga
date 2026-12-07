'use strict';

const { EmbedBuilder } = require('discord.js');
const { COLORS } = require('../config/constants');
const { formatDuration } = require('./time');

/** Standard response embed after a moderation action. */
function modResultEmbed(ctx, result, user, actionKey) {
  const lang = require('./i18n').languageOf(ctx.guild.id);
  const embed = new EmbedBuilder()
    .setColor(COLORS.success)
    .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
    .setDescription(`✅ ${ctx.t(actionKey, { user: `**${user.username}**` })}`)
    .addFields({ name: ctx.t('mod.field.case'), value: `#${result.case.case_number}`, inline: true });
  if (result.case.duration) embed.addFields({ name: ctx.t('mod.field.duration'), value: formatDuration(result.case.duration, lang), inline: true });
  if (result.case.reason) embed.addFields({ name: ctx.t('mod.field.reason'), value: result.case.reason });
  if (result.extra?.totalWarnings) embed.addFields({ name: ctx.t('mod.field.totalWarnings'), value: String(result.extra.totalWarnings), inline: true });
  if (result.extra?.automatic) {
    embed.addFields({ name: ctx.t('mod.autoApplied'), value: `${ctx.t(`mod.log.title.${result.extra.automatic.action}`)} (#${result.extra.automatic.case})` });
  }
  if (['ban', 'kick', 'timeout', 'warn'].includes(result.case.action)) {
    embed.setFooter({ text: result.dmSent ? ctx.t('mod.dmSent') : ctx.t('mod.dmNotSent') });
  }
  return embed;
}

module.exports = { modResultEmbed };
