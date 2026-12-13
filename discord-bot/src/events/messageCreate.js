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
    const handled = await commandHandler.handlePrefix(message);
    if (!handled) await ai.onMessage(message).catch((err) => logger.warn(`IA: ${err.message}`));
  },
};
