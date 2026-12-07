'use strict';

const { Events } = require('discord.js');
const guilds = require('../database/repositories/guilds');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('guilds');

module.exports = {
  name: Events.GuildDelete,
  async execute(guild) {
    if (!guild.available) return; // outage, not a removal
    guilds.markLeft(guild.id);
    logger.info(`Removido do servidor ${guild.name} (${guild.id}).`);
    bus.emit('bot:guilds');
  },
};
