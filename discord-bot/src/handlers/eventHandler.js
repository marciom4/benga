'use strict';

const fs = require('node:fs');
const path = require('node:path');
const registry = require('../bot/registry');
const logger = require('../utils/logger')('events');

// Eventos que sempre chegam a todos os clientes (entrada/saída de servidor, pronto, interações).
const ALWAYS = new Set(['clientReady', 'ready', 'guildCreate', 'guildDelete', 'interactionCreate']);

/** Descobre o servidor de um evento a partir do primeiro argumento. */
function guildIdOf(arg) {
  if (!arg || typeof arg !== 'object') return null;
  if (arg.constructor?.name === 'Guild') return arg.id;
  return arg.guildId || arg.guild?.id || arg.message?.guildId || arg.message?.guild?.id || null;
}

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
      if (!ALWAYS.has(event.name) && !registry.isHandler(client, guildIdOf(args[0]))) return;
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
