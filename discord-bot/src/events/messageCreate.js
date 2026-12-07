'use strict';

const { Events } = require('discord.js');
const stats = require('../services/statsService');
const commandHandler = require('../handlers/commandHandler');

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || message.webhookId) return;
    if (!message.author.bot) stats.increment(message.guild.id, 'messages');
    await commandHandler.handlePrefix(message);
  },
};
