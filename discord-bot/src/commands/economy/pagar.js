'use strict';

const eco = require('../../systems/economy');
const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'pagar',
  description: 'Manda dinheiro para outro membro',
  descriptionEn: 'Pay',
  module: 'economy',
  aliases: ['pay', 'pix'],
  cooldown: 5,
  options: [
    { name: 'usuario', type: 'user', description: 'Quem recebe', required: true },
    { name: 'valor', type: 'integer', description: 'Quanto', required: true, min: 1, max: 1_000_000_000 },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    if (user.bot) return ctx.reply({ embeds: [quick.error('Bots não usam dinheiro.')] }, { ephemeral: true });
    const r = eco.pay(ctx.guild.id, ctx.user.id, user.id, ctx.getInteger('valor'));
    if (!r.ok) return ctx.reply({ embeds: [quick.error(r.reason)] }, { ephemeral: true });
    return ctx.reply({ content: `<@${user.id}>`, embeds: [quick.success(`<@${ctx.user.id}> mandou ${eco.fmt(ctx.guild.id, ctx.getInteger('valor'))} para <@${user.id}>.`)], allowedMentions: { users: [user.id] } });
  },
};
