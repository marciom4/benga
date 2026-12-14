'use strict';

const { Events } = require('discord.js');

module.exports = {
  name: Events.WebhooksUpdate,
  async execute(channel) {
    if (channel.guild) await require('../systems/antinuke').record(channel.guild, 'webhook', null, `#${channel.name}`);
  },
};
