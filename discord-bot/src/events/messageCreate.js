'use strict';

const { Events } = require('discord.js');
const stats = require('../services/statsService');
const commandHandler = require('../handlers/commandHandler');
const ai = require('../systems/ai');
const logger = require('../utils/logger')('ia');

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || message.webhookId) return;
    if (!message.author.bot) stats.increment(message.guild.id, 'messages');
    if (await require('../systems/automod').onMessage(message).catch((err) => { logger.warn(`Automod: ${err.message}`); return false; })) return;
    require('../systems/levels').onMessage(message).catch((err) => logger.warn(`Níveis: ${err.message}`));
    const handled = await commandHandler.handlePrefix(message)
      || await require('../systems/customCommands').onMessage(message).catch((err) => { logger.warn(`Comandos personalizados: ${err.message}`); return false; });
    if (!handled) await ai.onMessage(message).catch((err) => logger.warn(`IA: ${err.message}`));
  },
};
