'use strict';

const config = require('../config');
const logger = require('../utils/logger')('owners');

const TTL = 10 * 60_000;
let cache = { ids: [], at: 0 };

/**
 * Bot owners: the OWNER_IDS variable plus the application owner from the Developer Portal
 * (or every member of the team that owns it). Cached for 10 minutes.
 */
async function ownerIds(client) {
  const ids = new Set(config.discord.ownerIds);
  if (client?.isReady?.() && Date.now() - cache.at > TTL) {
    try {
      const app = await client.application.fetch();
      const owner = app.owner;
      cache = { ids: owner ? (owner.members ? [...owner.members.keys()] : [owner.id]) : [], at: Date.now() };
    } catch (err) {
      logger.warn('Não foi possível consultar o dono da aplicação', err.message);
      cache = { ids: cache.ids, at: Date.now() - TTL + 60_000 }; // try again in a minute
    }
  }
  cache.ids.forEach((id) => ids.add(id));
  return [...ids];
}

const isOwner = async (client, userId) => !!userId && (await ownerIds(client)).includes(userId);

module.exports = { ownerIds, isOwner };
