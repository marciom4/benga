'use strict';

const { audit } = require('../database/repositories/logs');
const bus = require('./eventBus');
const logger = require('../utils/logger')('audit');

/**
 * Records an administrative action taken through the dashboard.
 * actor: { id, tag, ip }
 */
function record({ guildId, actor, action, module = null, key = null, oldValue, newValue }) {
  try {
    audit.insert({
      guild_id: guildId,
      user_id: actor?.id,
      user_tag: actor?.tag,
      action,
      module,
      key,
      old_value: oldValue,
      new_value: newValue,
      ip: actor?.ip,
    });
    bus.emit('audit', { guildId, actor, action, module, key, oldValue, newValue });
    if (guildId) bus.realtime(guildId, 'audit:new', { action, module, key, by: actor?.tag });
  } catch (err) {
    logger.error('Falha ao registrar auditoria', err);
  }
}

module.exports = { record };
