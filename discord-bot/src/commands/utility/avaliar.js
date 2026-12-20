'use strict';

const reviews = require('../../systems/reviews');
const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'avaliar',
  description: 'Deixe a sua avaliação de 1 a 5 estrelas',
  descriptionEn: 'Leave a review',
  module: 'reviews',
  slashOnly: true,
  cooldown: 5,
  async execute(ctx) {
    if (!ctx.isSlash) return ctx.reply({ embeds: [quick.info('Use o comando **/avaliar** (com barra) para abrir o formulário de avaliação.')] });
    return reviews.openModal(ctx.interaction);
  },
};
