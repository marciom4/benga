'use strict';

const { EmbedBuilder } = require('discord.js');
const eco = require('../../systems/economy');
const { economy: repo } = require('../../database/repositories/community');
const { COLORS } = require('../../config/constants');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
  name: 'ricos',
  description: 'Ranking de quem tem mais dinheiro',
  descriptionEn: 'Richest members',
  module: 'economy',
  aliases: ['baltop'],
  cooldown: 10,
  async execute(ctx) {
    const { rows } = repo.top(ctx.guild.id, 10);
    if (!rows.length) return ctx.reply({ content: 'Ninguém tem dinheiro ainda. Use /daily para começar!' });
    const lines = rows.map((r, i) => `${MEDALS[i] || `**${i + 1}.**`} <@${r.user_id}> — ${eco.fmt(ctx.guild.id, r.balance)}`);
    return ctx.reply({ embeds: [new EmbedBuilder().setColor(COLORS.primary).setTitle(`💰 Mais ricos — ${ctx.guild.name}`.slice(0, 256)).setDescription(lines.join('\n'))], allowedMentions: { parse: [] } });
  },
};
