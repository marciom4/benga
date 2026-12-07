'use strict';

const { Events } = require('discord.js');
const interactionHandler = require('../handlers/interactionHandler');

module.exports = {
  name: Events.InteractionCreate,
  execute: (interaction) => interactionHandler.handle(interaction),
};
