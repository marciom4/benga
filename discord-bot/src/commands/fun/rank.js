'use strict';

const { EmbedBuilder } = require('discord.js');
const levels = require('../../systems/levels');
const { COLORS } = require('../../config/constants');
const { fmtMinutes } = require('../../utils/format');

module.exports = {
  name: 'rank',
  description: 'Mostra seu nível e XP (ou de outro membro)',
  descriptionEn: 'Shows your level and XP',
  module: 'levels',
  aliases: ['nivel', 'level', 'xp-ver'],
  cooldown: 5,
  options: [{ name: 'usuario', type: 'user', description: 'Membro (padrão: você)', descriptionEn: 'Member' }],
  async execute(ctx) {
    const user = ctx.getUser('usuario') || ctx.user;
    if (user.bot) return ctx.reply({ content: 'Bots não ganham XP.' }, { ephemeral: true });
    const p = levels.profile(ctx.guild.id, user.id);
    const pct = Math.floor((p.current / p.needed) * 100);
    const embed = new EmbedBuilder()
      .setColor(COLORS.primary)
      .setAuthor({ name: user.globalName || user.username, iconURL: user.displayAvatarURL() })
      .setTitle(`Nível ${p.level}`)
      .setDescription(`\`${levels.bar(p.current, p.needed)}\` ${pct}%\n**${p.current.toLocaleString('pt-BR')}** / ${p.needed.toLocaleString('pt-BR')} XP para o nível ${p.level + 1}`)
      .addFields(
        { name: 'Posição', value: p.rank ? `#${p.rank}` : '—', inline: true },
        { name: 'XP total', value: p.total.toLocaleString('pt-BR'), inline: true },
        { name: 'Mensagens', value: p.messages.toLocaleString('pt-BR'), inline: true },
        { name: 'Tempo em call', value: fmtMinutes(p.voiceMinutes), inline: true },
      );
    return ctx.reply({ embeds: [embed] });
  },
};
