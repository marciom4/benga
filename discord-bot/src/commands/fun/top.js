'use strict';

const { EmbedBuilder } = require('discord.js');
const levels = require('../../systems/levels');
const { levels: repo } = require('../../database/repositories/levels');
const { COLORS } = require('../../config/constants');
const { fmtMinutes } = require('../../utils/format');

const MEDALS = ['🥇', '🥈', '🥉'];
const TITLES = { xp: 'Ranking de XP', messages: 'Ranking de mensagens', voice: 'Ranking de tempo em call' };

module.exports = {
  name: 'top',
  description: 'Ranking do servidor (XP, mensagens ou tempo em call)',
  descriptionEn: 'Server leaderboard',
  module: 'levels',
  aliases: ['ranking', 'leaderboard'],
  cooldown: 10,
  options: [{ name: 'tipo', type: 'string', description: 'O que comparar', choices: [{ name: 'XP', value: 'xp' }, { name: 'Mensagens', value: 'messages' }, { name: 'Tempo em call', value: 'voice' }] }],
  async execute(ctx) {
    const by = ['xp', 'messages', 'voice'].includes(ctx.getString('tipo')) ? ctx.getString('tipo') : 'xp';
    const { rows } = repo.top(ctx.guild.id, { by, limit: 10 });
    if (!rows.length) return ctx.reply({ content: 'Ninguém tem pontos ainda. Mande mensagens para começar!' });
    const lines = rows.map((r, i) => {
      const pos = MEDALS[i] || `**${i + 1}.**`;
      const value = by === 'messages' ? `${r.messages.toLocaleString('pt-BR')} mensagens` : by === 'voice' ? fmtMinutes(r.voice_minutes) : `Nível ${levels.levelInfo(r.xp).level} · ${r.xp.toLocaleString('pt-BR')} XP`;
      return `${pos} <@${r.user_id}> — ${value}`;
    });
    const mine = levels.profile(ctx.guild.id, ctx.user.id);
    const embed = new EmbedBuilder().setColor(COLORS.primary).setTitle(`${TITLES[by]} — ${ctx.guild.name}`.slice(0, 256)).setDescription(lines.join('\n'))
      .setFooter({ text: mine.rank ? `Você está em #${mine.rank} no XP` : 'Você ainda não tem XP' });
    return ctx.reply({ embeds: [embed] });
  },
};
