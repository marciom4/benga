'use strict';

const messages = require('./messages');
const roles = require('./roles');
const absences = require('./absences');
const autoMessages = require('./autoMessages');
// Carregados já no início: reagem quando a configuração muda no painel (entrar na call, atualizar o status da cidade).
require('./voiceStay');
require('./fivem');
const config = require('../config');
const { eventLogs, security } = require('../database/repositories/logs');
const { get } = require('../database');
const logger = require('../utils/logger')('scheduler');

const timers = [];

function every(ms, name, fn) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await fn();
    } catch (err) {
      logger.error(`Tarefa "${name}" falhou`, err);
    } finally {
      running = false;
    }
  }, ms);
  timer.unref();
  timers.push(timer);
}

/** Servidores que cada bot atende (sem repetir quando dois bots estão no mesmo servidor). */
function handledGuilds() {
  const registry = require('../bot/registry');
  return registry.all().flatMap((c) => [...c.guilds.cache.values()].filter((g) => registry.isHandler(c, g.id)));
}

let started = false;
function start(client) {
  if (started) return;
  started = true;
  every(15_000, 'mensagens agendadas', () => messages.processScheduled(client));
  every(30_000, 'cargos temporários', () => roles.processExpired(client));
  every(30_000, 'ausências', () => absences.processDue(client));
  every(30_000, 'anti-raid', () => require('./antiraid').sweep((id) => require('../bot/registry').findGuild(id)));
  every(60_000, 'verificação', () => require('./verification').sweep(require('../bot/registry').all().flatMap((c) => [...c.guilds.cache.values()].filter((g) => require('../bot/registry').isHandler(c, g.id)))));
  every(6 * 60 * 60_000, 'limpeza do atendimento', () => require('../services/chatbots').sweep());
  every(30 * 60_000, 'avisos da central', () => require('../services/notify').daily());
  every(30 * 60_000, 'vencimento dos bots', () => require('./botDelivery').sweep());
  setTimeout(() => require('./botDelivery').sweep().catch(() => null), 45_000).unref?.();
  every(20_000, 'pix automático', () => require('./store').sweepPix((id) => require('../bot/registry').findGuild(id)));
  every(15_000, 'sorteios', () => require('./giveaways').processDue((id) => require('../bot/registry').findGuild(id)));
  every(60_000, 'tempo em call', () => require('./voice').tick(require('../bot/registry').all().flatMap((c) => [...c.guilds.cache.values()].filter((g) => require('../bot/registry').isHandler(c, g.id)))));
  every(10 * 60_000, 'canais contadores', () => require('./counters').tick(handledGuilds()));
  every(10 * 60_000, 'calls temporárias', () => require('./tempVoice').sweep(handledGuilds()));
  every(2 * 60_000, 'bot na call', () => require('./voiceStay').sweep(handledGuilds()));
  every(60_000, 'status FiveM', () => require('./fivem').sweep(handledGuilds()));
  every(5 * 60_000, 'virada do farm', async () => { for (const g of handledGuilds()) await require('./farm').sweep(g).catch(() => null); });
  // Grava no arquivo principal do banco o que está no diário (-wal): o backup da hospedagem sai sempre completo.
  every(5 * 60_000, 'gravar banco', () => { get().pragma('wal_checkpoint(PASSIVE)'); });
  const findGuild = (id) => require('../bot/registry').findGuild(id);
  every(5 * 60_000, 'YouTube', () => require('./feeds').tick(findGuild, 'youtube'));
  every(2 * 60_000, 'Twitch', () => require('./feeds').tick(findGuild, 'twitch'));
  every(5 * 60_000, 'aniversários', () => require('./birthdays').tick(handledGuilds(), findGuild));
  every(20_000, 'enquetes', () => require('./polls').processDue(findGuild));
  every(30_000, 'eventos', () => require('./events').processDue(findGuild));
  every(5 * 60_000, 'bate-ponto', () => require('./duty').sweep(findGuild));
  every(10 * 60_000, 'relatórios', () => require('./reports').tick(handledGuilds()));
  every(20_000, 'lembretes', () => require('./reminders').tick(findGuild, client));
  every(20_000, 'mensagens automáticas', () => autoMessages.processDue((id) => require('../bot/registry').findGuild(id)));
  every(6 * 3600_000, 'limpeza', () => {
    const days = config.storage.logRetentionDays;
    if (days > 0) {
      const removed = eventLogs.purgeOlderThan(Date.now() - days * 86_400_000);
      if (removed) logger.info(`${removed} logs antigos removidos.`);
    }
    security.purgeOlderThan(Date.now() - 180 * 86_400_000);
    require('../database/repositories/levels').voiceTime.purgeOlderThan(new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10));
    require('../database/repositories/ai').purgeOlderThan(Date.now() - (days > 0 ? days : 90) * 86_400_000);
    get().prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  });
  logger.info('Agendador iniciado.');
}

function stop() {
  started = false;
  for (const t of timers.splice(0)) clearInterval(t);
}

module.exports = { start, stop };
