'use strict';

const { EventEmitter } = require('node:events');

/**
 * Process-wide event bus connecting the bot and the dashboard.
 * Events:
 *  - settings:updated  { guildId, module, data }
 *  - realtime          { guildId, event, payload }   → forwarded to Socket.IO rooms
 */
const bus = new EventEmitter();
bus.setMaxListeners(50);

/** Emits a real-time event to dashboards watching this guild. */
bus.realtime = (guildId, event, payload = {}) => bus.emit('realtime', { guildId, event, payload });

module.exports = bus;
