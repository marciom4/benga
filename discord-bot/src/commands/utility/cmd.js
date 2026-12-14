'use strict';

const custom = require('../../systems/customCommands');
const { customCommands: repo } = require('../../database/repositories/community');
const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'cmd',
  description: 'Usa um comando personalizado do servidor',
  descriptionEn: 'Runs a custom server command',
  module: 'customCommands',
  slashOnly: true,
  cooldown: 3,
  options: [
    { name: 'nome', type: 'string', description: 'Nome do comando (deixe vazio para ver a lista)', maxLength: 32 },
    { name: 'texto', type: 'string', description: 'Texto extra (vira {args})', maxLength: 500 },
  ],
  async execute(ctx) {
    const name = ctx.getString('nome');
    if (!name) {
      const list = custom.listFor(ctx.guild.id).filter((c) => custom.allowed(c, ctx.member, ctx.channel.id));
      if (!list.length) return ctx.reply({ embeds: [quick.info('Este servidor ainda não tem comandos personalizados.')] }, { ephemeral: true });
      return ctx.reply({ embeds: [quick.info(list.map((c) => `\`${c.name}\`${c.aliases.length ? ` (${c.aliases.join(', ')})` : ''}`).join(' · ').slice(0, 4000), 'Comandos personalizados')] }, { ephemeral: true });
    }
    const cmd = custom.findByName(ctx.guild.id, name);
    if (!cmd) return ctx.reply({ embeds: [quick.error(`Não existe o comando \`${name}\`. Use \`/cmd\` sem nome para ver a lista.`)] }, { ephemeral: true });
    if (!custom.allowed(cmd, ctx.member, ctx.channel.id)) return ctx.reply({ embeds: [quick.error('Você não pode usar este comando aqui.')] }, { ephemeral: true });
    const args = (ctx.getString('texto') || '').split(/\s+/).filter(Boolean);
    repo.used(cmd.id);
    return ctx.reply({ ...custom.payloadFor(cmd, { member: ctx.member, guild: ctx.guild, channel: ctx.channel, args }), allowedMentions: { parse: ['users'] } });
  },
};
