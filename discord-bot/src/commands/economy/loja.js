'use strict';

const { EmbedBuilder } = require('discord.js');
const settings = require('../../services/settingsService');
const eco = require('../../systems/economy');
const { quick } = require('../../utils/messageBuilder');
const { COLORS } = require('../../config/constants');

module.exports = {
  name: 'loja',
  description: 'Vê ou compra itens da loja do servidor',
  descriptionEn: 'Shop',
  module: 'economy',
  aliases: ['shop'],
  cooldown: 3,
  subcommands: [
    { name: 'ver', description: 'Mostra os itens à venda' },
    { name: 'comprar', description: 'Compra um item', options: [{ name: 'item', type: 'integer', description: 'Número do item (veja em /loja ver)', required: true, min: 1, max: 25 }] },
  ],
  async execute(ctx) {
    const cfg = settings.get(ctx.guild.id, 'economy');
    if (ctx.subcommand === 'comprar') {
      const r = await eco.buy(ctx.member, ctx.getInteger('item') - 1);
      if (!r.ok) return ctx.reply({ embeds: [quick.error(r.reason)] }, { ephemeral: true });
      return ctx.reply({ embeds: [quick.success(`Você comprou **${r.item.name}**${r.item.roleId ? ` e ganhou o cargo <@&${r.item.roleId}>` : ''}! Saldo: ${eco.fmt(ctx.guild.id, r.balance)}.`)], allowedMentions: { parse: [] } });
    }
    if (!cfg.shop.length) return ctx.reply({ embeds: [quick.info('A loja está vazia. A equipe adiciona itens pelo painel.')] }, { ephemeral: true });
    const lines = cfg.shop.map((it, i) => `**${i + 1}. ${it.name}** — ${eco.fmt(ctx.guild.id, it.price)}${it.roleId ? ` · cargo <@&${it.roleId}>` : ''}${it.description ? `\n${it.description}` : ''}`);
    return ctx.reply({ embeds: [new EmbedBuilder().setColor(COLORS.primary).setTitle(`🛒 Loja — ${ctx.guild.name}`.slice(0, 256)).setDescription(lines.join('\n\n').slice(0, 4000)).setFooter({ text: 'Compre com /loja comprar item:<número>' })], allowedMentions: { parse: [] } });
  },
};
