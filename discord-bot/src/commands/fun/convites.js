'use strict';

const { EmbedBuilder } = require('discord.js');
const { inviteJoins } = require('../../database/repositories/voiceInvites');
const { COLORS } = require('../../config/constants');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
  name: 'convites',
  description: 'Quantas pessoas você (ou outro membro) convidou, ou o ranking de convites',
  descriptionEn: 'Invite stats',
  module: 'invites',
  aliases: ['invites'],
  cooldown: 5,
  options: [
    { name: 'usuario', type: 'user', description: 'Membro (padrão: você)', descriptionEn: 'Member' },
    { name: 'ranking', type: 'boolean', description: 'Mostrar o ranking do servidor', descriptionEn: 'Show leaderboard' },
  ],
  async execute(ctx) {
    if (ctx.getBoolean('ranking')) {
      const { rows } = inviteJoins.top(ctx.guild.id, { limit: 10 });
      if (!rows.length) return ctx.reply({ content: 'Ninguém convidou ninguém ainda (ou o bot ainda não estava contando).' });
      const lines = rows.map((r, i) => `${MEDALS[i] || `**${i + 1}.**`} <@${r.inviter_id}> — **${r.valid}** convite(s) válido(s)${r.left_count ? ` · ${r.left_count} saíram` : ''}`);
      return ctx.reply({ embeds: [new EmbedBuilder().setColor(COLORS.primary).setTitle(`Ranking de convites — ${ctx.guild.name}`.slice(0, 256)).setDescription(lines.join('\n'))] });
    }
    const user = ctx.getUser('usuario') || ctx.user;
    const s = inviteJoins.statsOf(ctx.guild.id, user.id);
    const came = inviteJoins.lastOf(ctx.guild.id, user.id);
    const embed = new EmbedBuilder().setColor(COLORS.primary)
      .setAuthor({ name: user.globalName || user.username, iconURL: user.displayAvatarURL() })
      .setTitle(`${s.valid} convite(s) válido(s)`)
      .addFields(
        { name: 'Total que entrou', value: String(s.total), inline: true },
        { name: 'Saíram', value: String(s.left_count), inline: true },
        { name: 'Contas novas', value: String(s.fake), inline: true },
      )
      .setFooter({ text: 'Válido = ainda está no servidor e a conta não é nova.' });
    if (came) embed.addFields({ name: 'Entrou pelo convite de', value: came.inviter_id ? `<@${came.inviter_id}>` : came.code === 'vanity' ? 'Link personalizado do servidor' : 'Não deu para saber' });
    return ctx.reply({ embeds: [embed] });
  },
};
