'use strict';

const repo = require('../database/repositories/stats');
const settings = require('./settingsService');
const { dayKey } = require('../utils/time');
const logger = require('../utils/logger')('stats');

// Messages are very frequent: buffer them in memory and flush periodically.
const messageBuffer = new Map(); // `${guildId}|${date}` → count
let timer = null;

function dateFor(guildId) {
  let tz = 'UTC';
  try {
    tz = settings.get(guildId, 'general').timezone;
  } catch { /* ignore */ }
  return dayKey(Date.now(), tz);
}

function increment(guildId, field, amount = 1) {
  if (!guildId) return;
  if (field === 'messages') {
    const key = `${guildId}|${dateFor(guildId)}`;
    messageBuffer.set(key, (messageBuffer.get(key) || 0) + amount);
    return;
  }
  try {
    repo.increment(guildId, dateFor(guildId), field, amount);
  } catch (err) {
    logger.error('Falha ao incrementar estatística', err);
  }
}

function flush() {
  if (!messageBuffer.size) return;
  const entries = [...messageBuffer.entries()];
  messageBuffer.clear();
  for (const [key, count] of entries) {
    const [guildId, date] = key.split('|');
    try {
      repo.increment(guildId, date, 'messages', count);
    } catch (err) {
      logger.error('Falha ao gravar estatísticas de mensagens', err);
    }
  }
}

function start(intervalMs = 30_000) {
  if (timer) return;
  timer = setInterval(flush, intervalMs);
  timer.unref();
}

function stop() {
  clearInterval(timer);
  timer = null;
  flush();
}

/** Returns a continuous series of the last `days` days (missing days = 0). */
function series(guildId, days = 14, timezone = 'UTC') {
  flush();
  const dates = [];
  for (let i = days - 1; i >= 0; i--) dates.push(dayKey(Date.now() - i * 86_400_000, timezone));
  const rows = repo.range(guildId, dates[0]);
  const byDate = Object.fromEntries(rows.map((r) => [r.date, r]));
  return dates.map((date) => {
    const r = byDate[date] || {};
    return Object.fromEntries([['date', date], ...repo.FIELDS.map((f) => [f, r[f] || 0])]);
  });
}

function totals(guildId) {
  flush();
  return repo.totals(guildId);
}

module.exports = { increment, flush, start, stop, series, totals };
