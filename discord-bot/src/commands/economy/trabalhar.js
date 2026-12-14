'use strict';

const eco = require('../../systems/economy');
const { quick } = require('../../utils/messageBuilder');
const { discordTs } = require('../../utils/time');

const JOBS = ['entregou pizzas', 'editou um vídeo', 'consertou um computador', 'vendeu brigadeiros', 'deu aula particular', 'passeou com cachorros', 'fez um freela de design', 'lavou carros'];

module.exports = {
  name: 'trabalhar',
  description: 'Trabalha para ganhar dinheiro',
  descriptionEn: 'Work',
  module: 'economy',
  aliases: ['work', 'trampo'],
  cooldown: 3,
  async execute(ctx) {
    const r = eco.work(ctx.guild.id, ctx.user.id);
    if (!r.ok) return ctx.reply({ embeds: [quick.error(`Você está cansado. Pode trabalhar de novo ${discordTs(Date.now() + r.wait, 'R')}.`)] }, { ephemeral: true });
    const job = JOBS[Math.floor(Math.random() * JOBS.length)];
    return ctx.reply({ embeds: [quick.success(`Você ${job} e ganhou ${eco.fmt(ctx.guild.id, r.amount)}. Saldo: ${eco.fmt(ctx.guild.id, r.balance)}.`)] });
  },
};
