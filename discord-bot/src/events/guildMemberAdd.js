'use strict';

const { Events } = require('discord.js');
const logs = require('../systems/logs');
const welcome = require('../systems/welcome');
const roles = require('../systems/roles');
const registration = require('../systems/registration');
const stats = require('../services/statsService');
const bus = require('../services/eventBus');
const { t } = require('../utils/i18n');
const { discordTs } = require('../utils/time');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member) {
    const { guild } = member;
    stats.increment(guild.id, 'joins');
    bus.realtime(guild.id, 'member:join', { user: member.user.username, memberCount: guild.memberCount });
    const accountAgeDays = Math.floor((Date.now() - member.user.createdTimestamp) / 86_400_000);
    await Promise.allSettled([
      roles.onMemberJoin(member),
      registration.onMemberJoin(member),
      welcome.onJoin(member),
      logs.log(guild, 'memberJoin', {
        title: t(guild.id, 'logs.memberJoin'),
        actorId: member.id,
        summary: `${member.user.username} (${member.id})`,
        thumbnail: member.user.displayAvatarURL(),
        fields: [
          { name: t(guild.id, 'mod.field.user'), value: `<@${member.id}>`, inline: true },
          { name: t(guild.id, 'info.created'), value: `${discordTs(member.user.createdTimestamp, 'R')}${accountAgeDays < 7 ? ' ⚠️' : ''}`, inline: true },
          { name: t(guild.id, 'info.members'), value: String(guild.memberCount), inline: true },
        ],
        data: { bot: member.user.bot, accountAgeDays },
      }),
    ]);
  },
};
