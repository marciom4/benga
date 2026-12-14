'use strict';

const { reminders: repo } = require('../../database/repositories/community');
const { parseDuration, discordTs } = require('../../utils/time');
const { quick } = require('../../utils/messageBuilder');

const MAX = 25;
const YEAR = 365 * 86_400_000;

module.exports = {
  name: 'lembrete',
  description: 'O bot te lembra de algo depois de um tempo',
  descriptionEn: 'Reminders',
  module: 'reminders',
  aliases: ['lembrar', 'remind'],
  cooldown: 3,
  subcommands: [
    { name: 'criar', description: 'Cria um lembrete', options: [
      { name: 'tempo', type: 'string', description: 'Daqui a quanto tempo (ex.: 10m, 2h, 1d, 1w)', required: true, maxLength: 20 },
      { name: 'texto', type: 'string', description: 'Do que lembrar', required: true, maxLength: 500 },
    ] },
    { name: 'lista', description: 'Seus lembretes' },
    { name: 'apagar', description: 'Apaga um lembrete', options: [{ name: 'numero', type: 'integer', description: 'Número mostrado em /lembrete lista', required: true, min: 1 }] },
  ],
  async execute(ctx) {
    const gid = ctx.guild.id;
    if (ctx.subcommand === 'criar') {
      const ms = parseDuration(ctx.getString('tempo'));
      if (!ms || ms < 60_000 || ms > YEAR) return ctx.reply({ embeds: [quick.error('Tempo inválido. Use de 1 minuto até 1 ano, por exemplo `30m`, `2h`, `1d`.')] }, { ephemeral: true });
      if (repo.countOfUser(ctx.user.id) >= MAX) return ctx.reply({ embeds: [quick.error(`Você já tem ${MAX} lembretes. Apague algum antes.`)] }, { ephemeral: true });
      const due = Date.now() + ms;
      repo.create({ guild_id: gid, channel_id: ctx.channel.id, user_id: ctx.user.id, text: ctx.getString('texto').replace(/@(everyone|here)/g, '@​$1'), due_at: due });
      return ctx.reply({ embeds: [quick.success(`Vou te lembrar ${discordTs(due, 'R')} (${discordTs(due, 'f')}).`)] }, { ephemeral: true });
    }
    const mine = repo.ofUser(gid, ctx.user.id);
    if (ctx.subcommand === 'apagar') {
      const r = mine[ctx.getInteger('numero') - 1];
      if (!r) return ctx.reply({ embeds: [quick.error('Não achei esse lembrete. Veja os números em `/lembrete lista`.')] }, { ephemeral: true });
      repo.remove(r.id, ctx.user.id);
      return ctx.reply({ embeds: [quick.success('Lembrete apagado.')] }, { ephemeral: true });
    }
    if (!mine.length) return ctx.reply({ embeds: [quick.info('Você não tem lembretes neste servidor.')] }, { ephemeral: true });
    return ctx.reply({ embeds: [quick.info(mine.map((r, i) => `**${i + 1}.** ${discordTs(r.due_at, 'R')} — ${r.text.slice(0, 100)}`).join('\n'), 'Seus lembretes')] }, { ephemeral: true });
  },
};
