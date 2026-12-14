'use strict';

const eco = require('../../systems/economy');
const { quick } = require('../../utils/messageBuilder');
const { discordTs } = require('../../utils/time');

module.exports = {
  name: 'daily',
  description: 'Pega sua recompensa diária',
  descriptionEn: 'Daily reward',
  module: 'economy',
  aliases: ['diario'],
  cooldown: 3,
  async execute(ctx) {
    const r = eco.daily(ctx.guild.id, ctx.user.id);
    if (!r.ok) return ctx.reply({ embeds: [quick.error(`Você já pegou hoje. Volte ${discordTs(Date.now() + r.wait, 'R')}.`)] }, { ephemeral: true });
    return ctx.reply({ embeds: [quick.success(`Você ganhou ${eco.fmt(ctx.guild.id, r.amount)}! Agora tem ${eco.fmt(ctx.guild.id, r.balance)}.`)] });
  },
};
