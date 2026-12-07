'use strict';

const { Events, ActivityType } = require('discord.js');
const config = require('../config');
const guilds = require('../database/repositories/guilds');
const commandHandler = require('../handlers/commandHandler');
const scheduler = require('../systems/scheduler');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('ready');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    logger.info(`Conectado como ${client.user.tag} em ${client.guilds.cache.size} servidores.`);
    for (const guild of client.guilds.cache.values()) guilds.upsert(guild);

    if (config.discord.autoDeployCommands) {
      await commandHandler.deployCommands().catch((err) => logger.error('Falha ao registrar comandos slash', err));
    }

    const updatePresence = () => client.user.setPresence({
      activities: [{ name: `${client.guilds.cache.size} servidores • /ajuda`, type: ActivityType.Watching }],
      status: 'online',
    });
    updatePresence();
    setInterval(updatePresence, 10 * 60_000).unref();

    scheduler.start(client);
    bus.emit('bot:ready');
  },
};
