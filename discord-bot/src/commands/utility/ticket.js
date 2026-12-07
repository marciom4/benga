'use strict';

const tickets = require('../../systems/tickets');
const { quick } = require('../../utils/messageBuilder');
const repo = require('../../database/repositories/tickets');

module.exports = {
  name: 'ticket',
  description: 'Gerencia o ticket atual',
  descriptionEn: 'Manages the current ticket',
  module: 'tickets',
  subcommands: [
    { name: 'fechar', description: 'Fecha este ticket', descriptionEn: 'Closes this ticket', options: [{ name: 'motivo', type: 'string', description: 'Motivo do fechamento', maxLength: 500 }] },
    { name: 'reivindicar', description: 'Assume o atendimento deste ticket', descriptionEn: 'Claims this ticket', options: [] },
    { name: 'adicionar', description: 'Adiciona um membro ao ticket', descriptionEn: 'Adds a member', options: [{ name: 'usuario', type: 'user', description: 'Membro', required: true }] },
    { name: 'remover', description: 'Remove um membro do ticket', descriptionEn: 'Removes a member', options: [{ name: 'usuario', type: 'user', description: 'Membro', required: true }] },
    { name: 'renomear', description: 'Renomeia o canal do ticket', descriptionEn: 'Renames the ticket channel', options: [{ name: 'nome', type: 'string', description: 'Novo nome', required: true, maxLength: 90 }] },
  ],
  async execute(ctx) {
    const ticket = repo.tickets.findByChannel(ctx.channel.id);
    if (!ticket || ticket.status !== 'open') return ctx.reply({ embeds: [quick.error(ctx.t('tickets.error.notTicket'))] }, { ephemeral: true });
    const sub = ctx.subcommand;

    if (sub === 'fechar') {
      if (!tickets.canClose(ctx.member, ticket)) return ctx.reply({ embeds: [quick.error(ctx.t('tickets.error.cannotClose'))] }, { ephemeral: true });
      const reason = ctx.getString('motivo');
      const cfg = require('../../services/settingsService').get(ctx.guild.id, 'tickets');
      if (cfg.requireCloseReason && !reason) return ctx.reply({ embeds: [quick.error(ctx.t('tickets.error.reasonRequired'))] }, { ephemeral: true });
      await ctx.reply({ embeds: [quick.warning(ctx.t('tickets.closing', { seconds: cfg.closeDelaySeconds }))] });
      return tickets.closeTicket(ctx.guild, ticket, ctx.user, reason);
    }

    if (!tickets.isStaff(ctx.member, ticket)) return ctx.reply({ embeds: [quick.error(ctx.t('tickets.error.staffOnly'))] }, { ephemeral: true });

    if (sub === 'reivindicar') {
      if (ticket.claimed_by) return ctx.reply({ embeds: [quick.warning(ctx.t('tickets.error.alreadyClaimed', { user: `<@${ticket.claimed_by}>` }))] }, { ephemeral: true });
      repo.tickets.claim(ticket.id, ctx.user.id);
      return ctx.reply({ embeds: [quick.success(ctx.t('tickets.claimed', { user: `<@${ctx.user.id}>` }))] });
    }
    if (sub === 'adicionar' || sub === 'remover') {
      const user = ctx.getUser('usuario');
      const mode = sub === 'adicionar' ? 'add' : 'remove';
      const changed = await tickets.changeMembers(ctx.guild, ctx.channel, ticket, [user.id], mode, ctx.user);
      if (!changed.length) return ctx.reply({ embeds: [quick.warning(ctx.t('tickets.noChanges'))] }, { ephemeral: true });
      return ctx.reply({ embeds: [quick.success(ctx.t(mode === 'add' ? 'tickets.membersAdded' : 'tickets.membersRemoved', { users: `<@${user.id}>`, by: `<@${ctx.user.id}>` }))] });
    }
    if (sub === 'renomear') {
      const name = ctx.getString('nome').toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 90);
      await ctx.channel.setName(name, `Renomeado por ${ctx.user.username}`);
      return ctx.reply({ embeds: [quick.success(ctx.t('tickets.renamed', { name }))] });
    }
    return null;
  },
};
