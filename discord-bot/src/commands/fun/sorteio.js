'use strict';

const { ChannelType } = require('discord.js');
const giveaways = require('../../systems/giveaways');
const { quick } = require('../../utils/messageBuilder');
const { parseDuration } = require('../../utils/time');

module.exports = {
  name: 'sorteio',
  description: 'Cria e gerencia sorteios',
  descriptionEn: 'Giveaways',
  module: 'giveaways',
  subcommands: [
    {
      name: 'criar', description: 'Cria um sorteio',
      options: [
        { name: 'premio', type: 'string', description: 'O que vai ser sorteado', required: true, maxLength: 200 },
        { name: 'duracao', type: 'string', description: 'Quanto tempo dura (ex.: 30m, 2h, 1d, 1d12h)', required: true, maxLength: 20 },
        { name: 'ganhadores', type: 'integer', description: 'Quantos ganhadores (padrão 1)', min: 1, max: 50 },
        { name: 'canal', type: 'channel', description: 'Onde publicar (padrão: este canal)', channelTypes: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
        { name: 'cargo', type: 'role', description: 'Só quem tem este cargo pode participar' },
        { name: 'nivel', type: 'integer', description: 'Nível mínimo para participar', min: 1, max: 500 },
        { name: 'descricao', type: 'string', description: 'Texto extra', maxLength: 1000 },
      ],
    },
    { name: 'encerrar', description: 'Encerra um sorteio agora', options: [{ name: 'id', type: 'integer', description: 'Número do sorteio (#)', required: true, min: 1 }] },
    { name: 'refazer', description: 'Sorteia outro ganhador', options: [{ name: 'id', type: 'integer', description: 'Número do sorteio (#)', required: true, min: 1 }, { name: 'quantidade', type: 'integer', description: 'Quantos novos ganhadores', min: 1, max: 10 }] },
    { name: 'cancelar', description: 'Cancela um sorteio sem ganhador', options: [{ name: 'id', type: 'integer', description: 'Número do sorteio (#)', required: true, min: 1 }] },
  ],
  async execute(ctx) {
    if (!giveaways.canManage(ctx.member)) return ctx.reply({ embeds: [quick.error('Só a equipe de sorteios (ou quem pode gerenciar o servidor) pode usar este comando.')] }, { ephemeral: true });
    const sub = ctx.subcommand;
    await ctx.defer(true);
    try {
      if (sub === 'criar') {
        const duration = parseDuration(ctx.getString('duracao'));
        if (!duration) return ctx.reply({ embeds: [quick.error('Duração inválida. Use, por exemplo: 30m, 2h, 1d.')] });
        const role = ctx.getRole('cargo');
        const g = await giveaways.create(ctx.guild, {
          channel_id: (ctx.getChannel('canal') || ctx.channel).id, prize: ctx.getString('premio'), description: ctx.getString('descricao'),
          winners: ctx.getInteger('ganhadores') || 1, duration_ms: duration, required_roles: role ? [role.id] : [], min_level: ctx.getInteger('nivel') || 0,
        }, { id: ctx.user.id, tag: ctx.user.username });
        return ctx.reply({ embeds: [quick.success(`Sorteio **#${g.id}** criado! ${g.url ? `[Ver mensagem](${g.url})` : ''}`)] });
      }
      const id = ctx.getInteger('id');
      if (sub === 'encerrar') { const g = await giveaways.end(ctx.guild, id); return ctx.reply({ embeds: [quick.success(`Sorteio #${id} encerrado. ${g.winner_ids.length ? `Ganhador(es): ${g.winner_ids.map((w) => `<@${w}>`).join(', ')}` : 'Ninguém participou.'}`)] }); }
      if (sub === 'refazer') { const w = await giveaways.reroll(ctx.guild, id, ctx.getInteger('quantidade') || 1); return ctx.reply({ embeds: [quick.success(`Novo(s) ganhador(es): ${w.map((x) => `<@${x}>`).join(', ')}`)] }); }
      if (sub === 'cancelar') { await giveaways.cancel(ctx.guild, id); return ctx.reply({ embeds: [quick.success(`Sorteio #${id} cancelado.`)] }); }
    } catch (err) {
      return ctx.reply({ embeds: [quick.error(err.message)] });
    }
    return null;
  },
};
