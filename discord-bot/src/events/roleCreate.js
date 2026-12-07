'use strict';

// Role creation → "admin" log.
const { Events } = require('discord.js');
const logs = require('../systems/logs');
const { t } = require('../utils/i18n');

module.exports = {
  name: Events.GuildRoleCreate,
  async execute(role) {
    await logs.log(role.guild, 'admin', {
      title: t(role.guild.id, 'logs.roleCreate'),
      targetId: role.id,
      summary: `@${role.name} (${role.id})`,
      data: { name: role.name },
    });
  },
};
