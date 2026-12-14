'use strict';

const { Events, ActivityType } = require('discord.js');
const config = require('../config');
const guilds = require('../database/repositories/guilds');
const commandHandler = require('../handlers/commandHandler');
const scheduler = require('../systems/scheduler');
const bus = require('../services/eventBus');
const registry = require('../bot/registry');
const logger = require('../utils/logger')('ready');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    logger.info(`Conectado como ${client.user.tag} em ${client.guilds.cache.size} servidores.`);
    for (const guild of client.guilds.cache.values()) guilds.upsert(guild);

    const isMain = !client.botId || client.botId === 'main';
    if (config.discord.autoDeployCommands || !isMain) {
      await commandHandler.deployCommands(client).catch((err) => logger.error(`Falha ao registrar comandos slash (${client.user.tag})`, err));
    }

    const updatePresence = () => client.isReady() && client.user.setPresence({
      activities: [{ name: `${client.guilds.cache.size} servidores • /ajuda`, type: ActivityType.Watching }],
      status: 'online',
    });
    updatePresence();
    setInterval(updatePresence, 10 * 60_000).unref();

    bus.emit('bot:ready', { botId: client.botId || 'main' });
    // Convites e calls temporárias precisam saber o estado atual de cada servidor.
    setTimeout(async () => {
      const mine = [...client.guilds.cache.values()].filter((g) => registry.isHandler(client, g.id));
      for (const g of mine) await require('../systems/invites').loadGuild(g).catch(() => null);
      await require('../systems/tempVoice').sweep(mine).catch(() => null);
      require('../systems/voiceStay').sweep(mine);
    }, 5000).unref();
    if (isMain) {
      await registry.whenBooted();
      scheduler.start(client);
    }
  },
};
