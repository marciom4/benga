'use strict';

const { ChannelType } = require('discord.js');
const polls = require('../../systems/polls');
const { quick } = require('../../utils/messageBuilder');
const { parseDuration } = require('../../utils/time');

module.exports = {
  name: 'enquete',
  description: 'Cria e encerra enquetes',
  descriptionEn: 'Polls',
  module: 'polls',
  aliases: ['poll', 'votacao'],
  subcommands: [
    {
      name: 'criar', description: 'Cria uma enquete com botões de voto',
      options: [
        { name: 'pergunta', type: 'string', description: 'A pergunta', required: true, maxLength: 240 },
        { name: 'opcoes', type: 'string', description: 'As opções separadas por ; (ex.: Sim; Não; Talvez)', required: true, maxLength: 900 },
        { name: 'duracao', type: 'string', description: 'Quanto tempo fica aberta (ex.: 1h, 1d). Sem isso, fica aberta até encerrar.', maxLength: 20 },
        { name: 'multipla', type: 'boolean', description: 'Pode escolher mais de uma opção?' },
        { name: 'ocultar', type: 'boolean', description: 'Esconder o resultado até a enquete terminar?' },
        { name: 'canal', type: 'channel', description: 'Onde publicar (padrão: este canal)', channelTypes: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
      ],
    },
    { name: 'encerrar', description: 'Encerra uma enquete agora', options: [{ name: 'id', type: 'integer', description: 'Número da enquete (#)', required: true, min: 1 }] },
  ],
  async execute(ctx) {
    if (!polls.canManage(ctx.member)) return ctx.reply({ embeds: [quick.error('Só a equipe (ou quem pode gerenciar o servidor) pode criar enquetes.')] }, { ephemeral: true });
    await ctx.defer(true);
    try {
      if (ctx.subcommand === 'criar') {
        const raw = ctx.getString('duracao');
        const duration = raw ? parseDuration(raw) : null;
        if (raw && !duration) return ctx.reply({ embeds: [quick.error('Duração inválida. Use, por exemplo: 30m, 2h, 1d.')] });
        const p = await polls.create(ctx.guild, {
          channel_id: (ctx.getChannel('canal') || ctx.channel).id, question: ctx.getString('pergunta'),
          options: ctx.getString('opcoes').split(/[;|\n]/), multi: !!ctx.getBoolean('multipla'), hide_results: !!ctx.getBoolean('ocultar'), duration_ms: duration,
        }, { id: ctx.user.id, tag: ctx.user.username });
        return ctx.reply({ embeds: [quick.success(`Enquete **#${p.id}** criada! ${p.url ? `[Ver mensagem](${p.url})` : ''}`)] });
      }
      await polls.close(ctx.guild, ctx.getInteger('id'));
      return ctx.reply({ embeds: [quick.success(`Enquete #${ctx.getInteger('id')} encerrada.`)] });
    } catch (err) {
      return ctx.reply({ embeds: [quick.error(err.message)] });
    }
  },
};
