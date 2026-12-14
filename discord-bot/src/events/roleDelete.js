'use strict';

const { Events } = require('discord.js');
const logs = require('../systems/logs');
const { t } = require('../utils/i18n');

module.exports = {
  name: Events.GuildRoleDelete,
  async execute(role) {
    require('../systems/antinuke').record(role.guild, 'roleDelete', role.id, `@${role.name}`).catch(() => null);
    await logs.log(role.guild, 'admin', {
      title: t(role.guild.id, 'logs.roleDelete'),
      targetId: role.id,
      summary: `@${role.name} (${role.id})`,
      data: { name: role.name },
    });
  },
};
