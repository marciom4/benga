'use strict';

const { DateTime } = require('luxon');
const { autoMessages: repo } = require('../database/repositories/autoMessages');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const messages = require('./messages');
const logger = require('../utils/logger')('auto-messages');

const DAY_NAMES = ['', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const timezoneOf = (guildId) => settings.get(guildId, 'general').timezone || 'UTC';

/**
 * Next time a schedule fires after `after` (epoch ms).
 * schedule: { type: 'weekly', days: [1..7 (seg..dom)], times: ['HH:mm'] } | { type: 'interval', minutes }
 */
function nextRun(schedule, timezone, after = Date.now()) {
  if (schedule?.type === 'interval') return after + Math.max(5, schedule.minutes) * 60_000;
  if (schedule?.type !== 'weekly' || !schedule.days?.length || !schedule.times?.length) return null;
  const times = [...schedule.times].sort();
  const start = DateTime.fromMillis(after).setZone(timezone || 'UTC').startOf('day');
  for (let d = 0; d <= 8; d++) {
    const day = start.plus({ days: d });
    if (!schedule.days.includes(day.weekday)) continue;
    for (const t of times) {
      const [h, m] = t.split(':').map(Number);
      const at = day.set({ hour: h, minute: m, second: 0, millisecond: 0 }).toMillis();
      if (at > after) return at;
    }
  }
  return null;
}

function describe(schedule) {
  if (schedule?.type === 'interval') {
    const m = schedule.minutes;
    if (m % 1440 === 0) return `A cada ${m / 1440} dia(s)`;
    if (m % 60 === 0) return `A cada ${m / 60} hora(s)`;
    return `A cada ${m} minutos`;
  }
  if (schedule?.type === 'weekly') {
    const days = [...schedule.days].sort();
    const label = days.length === 7 ? 'Todo dia' : days.join() === '1,2,3,4,5' ? 'Seg a sex' : days.join() === '6,7' ? 'Fim de semana' : days.map((d) => DAY_NAMES[d]).join(', ');
    return `${label} às ${[...schedule.times].sort().join(', ')}`;
  }
  return '—';
}

/** Sends one automatic message now. Returns { errors, lastMessages }. */
async function deliver(guild, am) {
  const errors = [];
  const lastMessages = { ...am.last_messages };
  for (const channelId of am.channel_ids) {
    if (am.delete_previous && lastMessages[channelId]) {
      const channel = guild.channels.cache.get(channelId);
      const old = await channel?.messages?.fetch(lastMessages[channelId]).catch(() => null);
      await old?.delete().catch(() => null);
      delete lastMessages[channelId];
    }
    try {
      const msg = await messages.send(guild, channelId, am.payload, { authorId: am.created_by, mention: am.mention, source: 'auto' });
      lastMessages[channelId] = msg.id;
    } catch (err) {
      const name = guild.channels.cache.get(channelId)?.name;
      errors.push(`${name ? `#${name}` : channelId}: ${err.message}`);
    }
  }
  repo.markRun(am.id, { error: errors.join(' | ').slice(0, 500) || null, lastMessages });
  bus.realtime(guild.id, 'auto:run', { id: am.id, ok: !errors.length });
  return { errors, lastMessages };
}

/** Sends every automatic message that is due. `findGuild(id)` returns the guild from whichever bot is in it. */
async function processDue(findGuild) {
  const now = Date.now();
  for (const am of repo.due(now)) {
    const guild = findGuild(am.guild_id);
    if (!guild) continue; // the bot is not in this server (or is reconnecting): try again later
    const next = nextRun(am.schedule, timezoneOf(am.guild_id), now);
    if (!repo.claim(am.id, am.next_run_at, next)) continue;
    // Skip runs missed long ago (bot offline): only send if it is less than 10 minutes late.
    if (now - am.next_run_at > 10 * 60_000) {
      logger.info(`Mensagem automática #${am.id} atrasada (bot estava offline): pulando para o próximo horário.`);
      continue;
    }
    try {
      const { errors } = await deliver(guild, am);
      if (errors.length) logger.warn(`Mensagem automática #${am.id}: ${errors.join(' | ')}`);
    } catch (err) {
      logger.error(`Mensagem automática #${am.id} falhou`, err);
    }
  }
}

module.exports = { nextRun, describe, deliver, processDue, timezoneOf, DAY_NAMES };
