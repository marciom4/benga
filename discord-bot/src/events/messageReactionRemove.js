'use strict';

const { Events } = require('discord.js');
const roles = require('../systems/roles');

module.exports = {
  name: Events.MessageReactionRemove,
  async execute(reaction, user) {
    if (reaction.partial) await reaction.fetch().catch(() => null);
    await roles.handleReaction(reaction, user, false);
  },
};
