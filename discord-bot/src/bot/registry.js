'use strict';

/**
 * Todos os clientes do Discord em execução neste processo: o bot principal ("main")
 * e os bots extras conectados pelo dono no painel. Cada servidor é atendido por um só
 * cliente (o principal tem preferência), assim nada é respondido duas vezes.
 */
const clients = new Map(); // id → client  (ordem de inserção: main primeiro)

function register(id, client) {
  client.botId = String(id);
  clients.set(String(id), client);
}

function unregister(id) {
  clients.delete(String(id));
}

const primary = () => clients.get('main') || null;
const all = () => [...clients.values()];
const get = (id) => clients.get(String(id)) || null;

/** Cliente que atende o servidor (o primeiro, na ordem de registro, que está nele). */
function clientFor(guildId) {
  if (!guildId) return null;
  for (const c of clients.values()) if (c.guilds?.cache.has(guildId)) return c;
  return null;
}

const findGuild = (guildId) => clientFor(guildId)?.guilds.cache.get(guildId) || null;
const botIdOf = (guildId) => clientFor(guildId)?.botId || null;

/** True quando `client` é quem deve tratar eventos desse servidor. */
function isHandler(client, guildId) {
  if (!guildId || clients.size <= 1) return true;
  const owner = clientFor(guildId);
  return !owner || owner === client;
}

// O agendador só começa depois que os bots extras tentaram conectar, para não marcar
// como "bot fora do servidor" tarefas de servidores atendidos por um bot que ainda está entrando.
let markBooted;
const booted = new Promise((resolve) => { markBooted = resolve; });
const whenBooted = (timeoutMs = 60_000) => Promise.race([booted, new Promise((r) => setTimeout(r, timeoutMs).unref?.())]);

module.exports = {
  whenBooted, markBooted: () => markBooted(), register, unregister, primary, all, get, clientFor, findGuild, botIdOf, isHandler };
