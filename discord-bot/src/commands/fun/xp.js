'use strict';

const { PermissionFlagsBits } = require('discord.js');
const levels = require('../../systems/levels');
const { levels: repo } = require('../../database/repositories/levels');
const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'xp',
  description: '(Equipe) Dá, tira ou define o XP de um membro',
  descriptionEn: '(Staff) Manage member XP',
  module: 'levels',
  userPermission: PermissionFlagsBits.ManageGuild,
  subcommands: [
    { name: 'dar', description: 'Dá XP a um membro', options: [{ name: 'usuario', type: 'user', description: 'Membro', required: true }, { name: 'quantidade', type: 'integer', description: 'XP', required: true, min: 1, max: 1000000 }] },
    { name: 'tirar', description: 'Tira XP de um membro', options: [{ name: 'usuario', type: 'user', description: 'Membro', required: true }, { name: 'quantidade', type: 'integer', description: 'XP', required: true, min: 1, max: 1000000 }] },
    { name: 'definir-nivel', description: 'Coloca o membro num nível', options: [{ name: 'usuario', type: 'user', description: 'Membro', required: true }, { name: 'nivel', type: 'integer', description: 'Nível', required: true, min: 0, max: 500 }] },
    { name: 'zerar', description: 'Zera o XP de um membro', options: [{ name: 'usuario', type: 'user', description: 'Membro', required: true }] },
  ],
  async execute(ctx) {
    const user = ctx.getUser('usuario');
    const member = await ctx.guild.members.fetch(user.id).catch(() => null);
    if (!member || user.bot) return ctx.reply({ embeds: [quick.error('Membro não encontrado no servidor.')] }, { ephemeral: true });
    const sub = ctx.subcommand;
    if (sub === 'zerar') {
      repo.reset(ctx.guild.id, user.id);
      return ctx.reply({ embeds: [quick.success(`XP de <@${user.id}> zerado.`)] }, { ephemeral: true });
    }
    if (sub === 'definir-nivel') await levels.adjust(member, 'set', levels.totalXpFor(ctx.getInteger('nivel')));
    else await levels.adjust(member, sub === 'dar' ? 'add' : 'remove', ctx.getInteger('quantidade'));
    const p = levels.profile(ctx.guild.id, user.id);
    return ctx.reply({ embeds: [quick.success(`<@${user.id}> agora está no **nível ${p.level}** com ${p.total.toLocaleString('pt-BR')} XP.`)] }, { ephemeral: true });
  },
};
