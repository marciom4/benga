'use strict';

const { Events } = require('discord.js');
const guilds = require('../database/repositories/guilds');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('guilds');

module.exports = {
  name: Events.GuildCreate,
  async execute(guild) {
    guilds.upsert(guild);
    logger.info(`Adicionado ao servidor ${guild.name} (${guild.id}).`);
    bus.emit('bot:guilds');
    require('../systems/invites').loadGuild(guild).catch(() => null);
    require('../systems/botDelivery').onGuildJoin(guild).catch((err) => logger.warn(`Entrega do bot: ${err.message}`));
  },
};
