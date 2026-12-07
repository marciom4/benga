'use strict';

const fs = require('node:fs');
const path = require('node:path');
const logger = require('../utils/logger')('events');

/** Loads every file in src/events and binds it to the client. */
function loadEvents(client) {
  const dir = path.join(__dirname, '..', 'events');
  let count = 0;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const event = require(path.join(dir, file));
    if (!event.name || typeof event.execute !== 'function') {
      logger.warn(`Evento inválido ignorado: ${file}`);
      continue;
    }
    const wrapped = async (...args) => {
      try {
        await event.execute(...args, client);
      } catch (err) {
        logger.error(`Erro no evento ${event.name} (${file})`, err);
      }
    };
    if (event.once) client.once(event.name, wrapped);
    else client.on(event.name, wrapped);
    count++;
  }
  logger.info(`${count} eventos registrados.`);
}

module.exports = { loadEvents };
