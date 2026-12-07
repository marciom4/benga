'use strict';

const { PermissionFlagsBits } = require('discord.js');
const roles = require('../../systems/roles');
const { temp } = require('../../database/repositories/roles');
const { quick } = require('../../utils/messageBuilder');
const { discordTs } = require('../../utils/time');

module.exports = {
  name: 'cargotemp',
  description: 'Gerencia cargos temporários',
  descriptionEn: 'Manages temporary roles',
  module: 'tempRoles',
  userPermission: PermissionFlagsBits.ManageRoles,
  botPermissions: [PermissionFlagsBits.ManageRoles],
  subcommands: [
    {
      name: 'adicionar', description: 'Dá um cargo por tempo limitado', descriptionEn: 'Gives a role for a limited time',
      options: [
        { name: 'usuario', type: 'user', description: 'Membro', required: true },
        { name: 'cargo', type: 'role', description: 'Cargo', required: true },
        { name: 'duracao', type: 'string', description: 'Duração (ex: 1h, 7d)', required: true, maxLength: 20 },
      ],
    },
    {
      name: 'remover', description: 'Remove um cargo temporário antes do prazo', descriptionEn: 'Removes a temporary role',
      options: [
        { name: 'usuario', type: 'user', description: 'Membro', required: true },
        { name: 'cargo', type: 'role', description: 'Cargo', required: true },
      ],
    },
    { name: 'listar', description: 'Lista os cargos temporários ativos', descriptionEn: 'Lists active temporary roles', options: [] },
  ],
  async execute(ctx) {
    const actor = { id: ctx.user.id, tag: ctx.user.username };
    const sub = ctx.subcommand;
    if (sub === 'adicionar') {
      const user = ctx.getUser('usuario');
      const role = ctx.getRole('cargo');
      if (ctx.member.id !== ctx.guild.ownerId && ctx.member.roles.highest.comparePositionTo(role) <= 0) {
        return ctx.reply({ embeds: [quick.error(ctx.t('roles.error.aboveYou'))] }, { ephemeral: true });
      }
      const record = await roles.giveTemporary(ctx.guild, { userId: user.id, roleId: role.id, duration: ctx.getString('duracao'), actor });
      return ctx.reply({ embeds: [quick.success(ctx.t('roles.tempGiven', { user: `<@${user.id}>`, role: `<@&${role.id}>`, time: discordTs(record.expires_at, 'R') }))] });
    }
    if (sub === 'remover') {
      const user = ctx.getUser('usuario');
      const role = ctx.getRole('cargo');
      const active = temp.listActive(ctx.guild.id).find((r) => r.user_id === user.id && r.role_id === role.id);
      if (!active) return ctx.reply({ embeds: [quick.error(ctx.t('roles.error.tempNotFound'))] }, { ephemeral: true });
      await roles.removeTemporary(ctx.guild, active.id, actor);
      return ctx.reply({ embeds: [quick.success(ctx.t('roles.tempRemoved', { user: `<@${user.id}>`, role: `<@&${role.id}>` }))] });
    }
    const list = temp.listActive(ctx.guild.id);
    const text = list.length ? list.slice(0, 25).map((r) => `<@${r.user_id}> • <@&${r.role_id}> • ${discordTs(r.expires_at, 'R')}`).join('\n') : ctx.t('roles.tempNone');
    return ctx.reply({ embeds: [quick.info(text, ctx.t('roles.tempTitle'))] }, { ephemeral: true });
  },
};
