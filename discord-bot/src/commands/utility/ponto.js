'use strict';

const { EmbedBuilder } = require('discord.js');
const duty = require('../../systems/duty');
const settings = require('../../services/settingsService');
const { duty: repo } = require('../../database/repositories/engage');
const { quick } = require('../../utils/messageBuilder');
const { hasAnyRole } = require('../../utils/permissions');

const DAY = 86_400_000;

module.exports = {
  name: 'ponto',
  description: 'Bate-ponto: entrar e sair de serviço e ver as horas',
  descriptionEn: 'Duty clock',
  module: 'teams',
  cooldown: 3,
  subcommands: [
    { name: 'entrar', description: 'Entra em serviço' },
    { name: 'sair', description: 'Sai de serviço' },
    { name: 'horas', description: 'Mostra as suas horas (ou de outra pessoa)', options: [{ name: 'membro', type: 'user', description: 'De quem ver as horas' }] },
    { name: 'ranking', description: 'Quem ficou mais tempo em serviço', options: [{ name: 'dias', type: 'integer', description: 'Período em dias (padrão 7)', min: 1, max: 90 }] },
    { name: 'agora', description: 'Quem está em serviço agora' },
  ],
  async execute(ctx) {
    const cfg = settings.get(ctx.guild.id, 'teams');
    const sub = ctx.subcommand;
    if (sub === 'entrar') {
      if (cfg.allowedRoles.length && !hasAnyRole(ctx.member, [...cfg.allowedRoles, ...cfg.managerRoles])) return ctx.reply({ embeds: [quick.error('Você não tem permissão para bater ponto.')] }, { ephemeral: true });
      const r = await duty.start(ctx.guild, ctx.member);
      return ctx.reply({ embeds: [r.ok ? quick.success('Você entrou em serviço. Bom trabalho!') : quick.info('Você já está em serviço.')] }, { ephemeral: true });
    }
    if (sub === 'sair') {
      const r = await duty.stop(ctx.guild, ctx.user.id);
      return ctx.reply({ embeds: [r.ok ? quick.success(`Você saiu de serviço. Tempo desta vez: **${duty.fmtMs(r.ms)}**.`) : quick.info('Você não está em serviço.')] }, { ephemeral: true });
    }
    if (sub === 'horas') {
      const user = ctx.getUser('membro') || ctx.user;
      if (user.id !== ctx.user.id && !duty.canManage(ctx.member)) return ctx.reply({ embeds: [quick.error('Só a gerência pode ver as horas de outra pessoa.')] }, { ephemeral: true });
      const h = duty.hoursOf(ctx.guild.id, user.id);
      return ctx.reply({ embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle(`⏱️ Horas de ${user.globalName || user.username}`).addFields(
        { name: '24 horas', value: duty.fmtMs(h.today), inline: true }, { name: '7 dias', value: duty.fmtMs(h.week), inline: true }, { name: '30 dias', value: duty.fmtMs(h.month), inline: true },
      ).setDescription(h.open ? `🟢 Em serviço desde <t:${Math.floor(h.open.started_at / 1000)}:t>.` : '🔴 Fora de serviço.')] }, { ephemeral: true });
    }
    if (sub === 'ranking') {
      const days = ctx.getInteger('dias') || 7;
      const rows = repo.ranking(ctx.guild.id, Date.now() - days * DAY).slice(0, 15);
      const text = rows.map((r, i) => `**${i + 1}.** <@${r.user_id}> · ${duty.fmtMs(r.ms)} (${r.sessions} turno(s))`).join('\n') || '*Ninguém bateu ponto nesse período.*';
      return ctx.reply({ embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle(`🏆 Ranking de horas (${days} dias)`).setDescription(text)], allowedMentions: { parse: [] } });
    }
    const list = repo.onDuty(ctx.guild.id);
    const text = list.map((s) => `🟢 <@${s.user_id}> · desde <t:${Math.floor(s.started_at / 1000)}:t>`).join('\n') || '*Ninguém em serviço agora.*';
    return ctx.reply({ embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle(`👥 Em serviço agora (${list.length})`).setDescription(text.slice(0, 4000))], allowedMentions: { parse: [] } });
  },
};
