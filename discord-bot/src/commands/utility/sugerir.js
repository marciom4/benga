'use strict';

const suggestions = require('../../systems/suggestions');
const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'sugerir',
  description: 'Envia uma sugestão para o servidor',
  descriptionEn: 'Sends a suggestion',
  module: 'suggestions',
  aliases: ['suggest', 'sugestao'],
  cooldown: 30,
  options: [
    { name: 'titulo', type: 'string', description: 'Título da sugestão', descriptionEn: 'Title', required: true, maxLength: 100 },
    { name: 'descricao', type: 'string', description: 'Descreva sua sugestão', descriptionEn: 'Description', required: true, maxLength: 2000 },
  ],
  async execute(ctx) {
    await ctx.defer(true);
    const s = await suggestions.create(ctx.guild, ctx.member, ctx.getString('titulo'), ctx.getString('descricao'));
    await ctx.reply({ embeds: [quick.success(ctx.t('sug.created', { number: s.number, channel: `<#${s.channel_id}>` }))] }, { ephemeral: true });
  },
};
