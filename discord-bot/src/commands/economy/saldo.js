'use strict';

const eco = require('../../systems/economy');
const { economy: repo } = require('../../database/repositories/community');
const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'saldo',
  description: 'Mostra quanto dinheiro você (ou outro membro) tem',
  descriptionEn: 'Balance',
  module: 'economy',
  aliases: ['carteira', 'balance', 'bal'],
  cooldown: 3,
  options: [{ name: 'usuario', type: 'user', description: 'Membro (padrão: você)' }],
  async execute(ctx) {
    const user = ctx.getUser('usuario') || ctx.user;
    const { balance } = repo.get(ctx.guild.id, user.id);
    return ctx.reply({ embeds: [quick.info(`${user.id === ctx.user.id ? 'Você tem' : `<@${user.id}> tem`} ${eco.fmt(ctx.guild.id, balance)}.`)], allowedMentions: { parse: [] } });
  },
};
