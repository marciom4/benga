'use strict';

const { Events } = require('discord.js');
const guilds = require('../database/repositories/guilds');
const logs = require('../systems/logs');
const { t } = require('../utils/i18n');

module.exports = {
  name: Events.GuildUpdate,
  async execute(before, after) {
    guilds.upsert(after);
    const changes = [];
    if (before.name !== after.name) changes.push({ name: t(after.id, 'logs.field.name'), value: `${before.name} → ${after.name}` });
    if (before.icon !== after.icon) changes.push({ name: t(after.id, 'logs.field.icon'), value: t(after.id, 'logs.changed') });
    if (before.verificationLevel !== after.verificationLevel) changes.push({ name: t(after.id, 'info.verification'), value: `${before.verificationLevel} → ${after.verificationLevel}` });
    if (!changes.length) return;
    await logs.log(after, 'admin', { title: t(after.id, 'logs.guildUpdate'), summary: t(after.id, 'logs.guildUpdate'), fields: changes });
  },
};
