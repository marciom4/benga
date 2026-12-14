'use strict';

const { EmbedBuilder } = require('discord.js');
const config = require('../../config');
const settings = require('../../services/settingsService');

const CATEGORY_LABEL = { moderation: '🛡️ Moderação', info: 'ℹ️ Informações', utility: '🧰 Utilidades', fun: '🎉 Comunidade', economy: '💰 Economia' };

module.exports = {
  name: 'ajuda',
  description: 'Lista os comandos disponíveis',
  descriptionEn: 'Lists available commands',
  aliases: ['help', 'comandos'],
  options: [],
  async execute(ctx) {
    const { commands } = require('../../handlers/commandHandler');
    const { prefix } = settings.get(ctx.guild.id, 'general');
    const prefixOn = settings.isEnabled(ctx.guild.id, 'prefixCommands');
    const groups = {};
    for (const c of commands.values()) {
      if (c.module && !settings.isEnabled(ctx.guild.id, c.module)) continue;
      (groups[c.category] ||= []).push(c);
    }
    const embed = new EmbedBuilder().setColor(0x22c55e).setTitle(`${config.brandName} — ${ctx.t('help.title')}`)
      .setDescription(ctx.t('help.description', { prefix: prefixOn ? `\`${prefix}\`` : '—', url: config.web.baseUrl }));
    for (const [cat, list] of Object.entries(groups)) {
      embed.addFields({ name: CATEGORY_LABEL[cat] || cat, value: list.map((c) => `\`/${c.name}\` — ${c.description}`).join('\n').slice(0, 1024) });
    }
    await ctx.reply({ embeds: [embed] }, { ephemeral: true });
  },
};
