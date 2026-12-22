'use strict';

// Mudança de cargo → anti-nuke (permissões perigosas).
const { Events } = require('discord.js');

module.exports = {
  name: Events.GuildRoleUpdate,
  async execute(before, after) {
    if (before.permissions.bitfield === after.permissions.bitfield) return;
    await require('../systems/antinuke').onRoleUpdate(before, after).catch(() => null);
  },
};
