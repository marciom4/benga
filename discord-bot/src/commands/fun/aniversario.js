'use strict';

const { EmbedBuilder } = require('discord.js');
const settings = require('../../services/settingsService');
const birthdays = require('../../systems/birthdays');
const { birthdays: repo } = require('../../database/repositories/community');
const { quick } = require('../../utils/messageBuilder');
const { COLORS } = require('../../config/constants');

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const fmt = (b) => `${b.day} de ${MONTHS[b.month - 1]}`;

module.exports = {
  name: 'aniversario',
  description: 'Registra seu aniversário para o servidor comemorar',
  descriptionEn: 'Birthdays',
  module: 'birthdays',
  aliases: ['niver', 'birthday'],
  cooldown: 3,
  subcommands: [
    { name: 'definir', description: 'Diz o dia do seu aniversário', options: [
      { name: 'dia', type: 'integer', description: 'Dia (1 a 31)', required: true, min: 1, max: 31 },
      { name: 'mes', type: 'integer', description: 'Mês (1 a 12)', required: true, min: 1, max: 12 },
      { name: 'ano', type: 'integer', description: 'Ano (opcional, para mostrar a idade)', min: 1900, max: 2100 },
    ] },
    { name: 'remover', description: 'Apaga seu aniversário' },
    { name: 'ver', description: 'Mostra o aniversário de alguém', options: [{ name: 'usuario', type: 'user', description: 'Membro (padrão: você)' }] },
    { name: 'proximos', description: 'Próximos aniversários do servidor' },
  ],
  async execute(ctx) {
    const gid = ctx.guild.id;
    switch (ctx.subcommand) {
      case 'definir': {
        const day = ctx.getInteger('dia'); const month = ctx.getInteger('mes'); const year = ctx.getInteger('ano') ?? null;
        if (!birthdays.validDate(day, month, year)) return ctx.reply({ embeds: [quick.error('Essa data não existe.')] }, { ephemeral: true });
        repo.set(gid, ctx.user.id, month, day, year);
        return ctx.reply({ embeds: [quick.success(`Anotado! Seu aniversário é dia **${fmt({ day, month })}**. 🎂`)] }, { ephemeral: true });
      }
      case 'remover':
        repo.remove(gid, ctx.user.id);
        return ctx.reply({ embeds: [quick.success('Seu aniversário foi apagado.')] }, { ephemeral: true });
      case 'ver': {
        const user = ctx.getUser('usuario') || ctx.user;
        const b = repo.find(gid, user.id);
        return ctx.reply({ embeds: [quick.info(b ? `O aniversário de <@${user.id}> é dia **${fmt(b)}**.` : `<@${user.id}> ainda não registrou o aniversário. Use \`/aniversario definir\`.`)] }, { ephemeral: true });
      }
      default: {
        const list = birthdays.upcoming(gid, settings.get(gid, 'general').timezone, 10);
        if (!list.length) return ctx.reply({ embeds: [quick.info('Ninguém registrou aniversário ainda. Use `/aniversario definir`.')] });
        return ctx.reply({ embeds: [new EmbedBuilder().setColor(COLORS.primary).setTitle('🎂 Próximos aniversários').setDescription(list.map((b) => `**${fmt(b)}** — <@${b.user_id}>`).join('\n'))], allowedMentions: { parse: [] } });
      }
    }
  },
};
