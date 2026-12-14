'use strict';

const tempVoice = require('../../systems/tempVoice');
const { quick } = require('../../utils/messageBuilder');

const user = (desc) => ({ name: 'usuario', type: 'user', description: desc, required: true });

module.exports = {
  name: 'call',
  description: 'Gerencia a sua call temporária',
  descriptionEn: 'Manage your temporary voice channel',
  module: 'tempVoice',
  cooldown: 3,
  subcommands: [
    { name: 'nome', description: 'Muda o nome da sua call', options: [{ name: 'nome', type: 'string', description: 'Novo nome', required: true, maxLength: 100 }] },
    { name: 'limite', description: 'Limite de pessoas (0 = sem limite)', options: [{ name: 'quantidade', type: 'integer', description: 'De 0 a 99', required: true, min: 0, max: 99 }] },
    { name: 'trancar', description: 'Ninguém novo entra' },
    { name: 'destrancar', description: 'Qualquer um pode entrar de novo' },
    { name: 'permitir', description: 'Deixa uma pessoa entrar mesmo trancada', options: [user('Quem pode entrar')] },
    { name: 'expulsar', description: 'Tira alguém da sua call', options: [user('Quem sai')] },
    { name: 'transferir', description: 'Passa a call para outra pessoa', options: [user('Novo dono (precisa estar na call)')] },
  ],
  async execute(ctx) {
    const err = (m) => ctx.reply({ embeds: [quick.error(m)] }, { ephemeral: true });
    const ok = (m) => ctx.reply({ embeds: [quick.success(m)] }, { ephemeral: true });
    const channel = ctx.member.voice?.channel;
    if (!channel || !tempVoice.ownerOf(channel.id)) return err('Entre na sua call temporária para usar este comando.');
    if (tempVoice.ownerOf(channel.id) !== ctx.member.id) return err(`Só o dono da call (<@${tempVoice.ownerOf(channel.id)}>) pode fazer isso.`);
    const everyone = ctx.guild.roles.everyone.id;
    const why = `Call temporária: ${ctx.user.username}`;
    try {
      switch (ctx.subcommand) {
        case 'nome': await channel.setName(ctx.getString('nome').slice(0, 100), why); return ok('Nome alterado. (O Discord só deixa trocar o nome 2 vezes a cada 10 minutos.)');
        case 'limite': await channel.setUserLimit(ctx.getInteger('quantidade'), why); return ok(ctx.getInteger('quantidade') ? `Limite: ${ctx.getInteger('quantidade')} pessoas.` : 'Sem limite de pessoas.');
        case 'trancar': await channel.permissionOverwrites.edit(everyone, { Connect: false }, { reason: why }); await channel.permissionOverwrites.edit(ctx.member.id, { Connect: true }); return ok('🔒 Call trancada. Use `/call permitir` para deixar alguém entrar.');
        case 'destrancar': await channel.permissionOverwrites.edit(everyone, { Connect: null }, { reason: why }); return ok('🔓 Call destrancada.');
        case 'permitir': { const u = ctx.getUser('usuario'); await channel.permissionOverwrites.edit(u.id, { Connect: true, ViewChannel: true }, { reason: why }); return ok(`<@${u.id}> pode entrar.`); }
        case 'expulsar': {
          const u = ctx.getUser('usuario');
          if (u.id === ctx.user.id) return err('Você não pode se expulsar.');
          const target = channel.members.get(u.id);
          await channel.permissionOverwrites.edit(u.id, { Connect: false }, { reason: why });
          if (target) await target.voice.disconnect(why);
          return ok(`<@${u.id}> foi tirado(a) da call e não pode voltar.`);
        }
        case 'transferir': {
          const u = ctx.getUser('usuario');
          if (!channel.members.has(u.id) || u.bot) return err('A pessoa precisa estar na call.');
          tempVoice._repo.setOwner(channel.id, u.id);
          await channel.permissionOverwrites.edit(u.id, { ManageChannels: true, MoveMembers: true, MuteMembers: true, Connect: true, ViewChannel: true });
          await channel.permissionOverwrites.delete(ctx.member.id).catch(() => null);
          return ok(`A call agora é de <@${u.id}>.`);
        }
        default: return err('Comando desconhecido.');
      }
    } catch (e) {
      return err(`Não consegui: ${e.message}. O bot precisa da permissão "Gerenciar canais".`);
    }
  },
};
