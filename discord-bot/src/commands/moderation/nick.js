'use strict';

const { PermissionFlagsBits } = require('discord.js');
const logs = require('../../systems/logs');
const { quick } = require('../../utils/messageBuilder');
const { checkHierarchy } = require('../../utils/permissions');
const { discordTs } = require('../../utils/time');

module.exports = {
  name: 'nick',
  description: 'Altera o apelido de um membro (vazio = remover)',
  descriptionEn: "Changes a member's nickname",
  module: 'moderation',
  userPermission: PermissionFlagsBits.ManageNicknames,
  botPermissions: [PermissionFlagsBits.ManageNicknames],
  options: [
    { name: 'usuario', type: 'user', description: 'Membro', descriptionEn: 'Member', required: true },
    { name: 'apelido', type: 'string', description: 'Novo apelido (deixe vazio para remover)', descriptionEn: 'New nickname', maxLength: 32 },
  ],
  async execute(ctx) {
    const member = ctx.getMember('usuario');
    if (!member) return ctx.reply({ embeds: [quick.error(ctx.t('mod.error.notMember'))] }, { ephemeral: true });
    const problem = member.id === ctx.user.id ? null : checkHierarchy(ctx.member, member);
    if (problem && problem !== 'mod.error.self') return ctx.reply({ embeds: [quick.error(ctx.t(problem))] }, { ephemeral: true });
    const nickname = ctx.getString('apelido')?.trim() || null;
    const before = member.nickname;
    await member.setNickname(nickname, `Alterado por ${ctx.user.username}`);
    await logs.log(ctx.guild, 'memberNickname', {
      title: ctx.t('mod.log.title.nick'),
      actorId: ctx.user.id,
      targetId: member.id,
      summary: `<@${member.id}>: ${before || member.user.username} → ${nickname || member.user.username}`,
      fields: [
        { name: ctx.t('mod.field.moderator'), value: `<@${ctx.user.id}>`, inline: true },
        { name: ctx.t('mod.field.date'), value: discordTs(Date.now(), 'F'), inline: true },
      ],
      data: { before, after: nickname },
    });
    await ctx.reply({ embeds: [quick.success(nickname ? ctx.t('mod.nickChanged', { user: `<@${member.id}>`, nick: nickname }) : ctx.t('mod.nickReset', { user: `<@${member.id}>` }))] });
  },
};
