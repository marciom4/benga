'use strict';

const { EmbedBuilder } = require('discord.js');
const { DateTime } = require('luxon');
const { absences: repo } = require('../database/repositories/absences');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { buildContext, apply } = require('../utils/placeholders');
const { parseDay } = require('../utils/time');
const { t } = require('../utils/i18n');
const logger = require('../utils/logger')('absences');

const MAX_DAYS = 365;
const DEFAULT_RETURN_MESSAGE = 'Bem-vindo(a) de volta, {user.name}! Sua ausência em **{server}** terminou hoje e o cargo de ausente foi removido.';

const timezoneOf = (guildId) => settings.get(guildId, 'general').timezone || 'UTC';
const formatDay = (ms, timezone) => DateTime.fromMillis(Number(ms)).setZone(timezone).toFormat('dd/MM/yyyy');

/**
 * Reads the start and return dates from a form's answers.
 * @returns {{ ok: true, starts_at: number, ends_at: number } | { ok: false, key: string, vars?: object }}
 */
function readDates(guildId, form, answers) {
  const tz = timezoneOf(guildId);
  const cfg = form.absence;
  const startText = answers[cfg.start_question]?.answer;
  const endText = answers[cfg.end_question]?.answer;
  const today = DateTime.now().setZone(tz).startOf('day');

  const start = parseDay(startText, tz);
  if (!start) return { ok: false, key: 'absence.error.startInvalid', vars: { value: startText || '—' } };
  if (start < today) return { ok: false, key: 'absence.error.startPast' };
  if (start > today.plus({ days: MAX_DAYS })) return { ok: false, key: 'absence.error.tooFar', vars: { days: MAX_DAYS } };

  const end = parseDay(endText, tz, start.plus({ days: 1 }));
  if (!end) return { ok: false, key: 'absence.error.endInvalid', vars: { value: endText || '—' } };
  if (end <= start) return { ok: false, key: 'absence.error.endBeforeStart' };
  if (end.diff(start, 'days').days > MAX_DAYS) return { ok: false, key: 'absence.error.tooLong', vars: { days: MAX_DAYS } };
  return { ok: true, starts_at: start.toMillis(), ends_at: end.toMillis() };
}

/** Text with both days, for messages and embeds. */
function describe(guildId, absence) {
  const tz = timezoneOf(guildId);
  return { start: formatDay(absence.starts_at, tz), end: formatDay(absence.ends_at, tz) };
}

/**
 * Registers an absence and, if it starts today, gives the role right away.
 * @param {object} data { user_id, user_tag, form_id, form_name, response_id, role_id, starts_at, ends_at, reason, return_message }
 * @returns {Promise<{ absence: object|null, warning: string|null }>}
 */
async function schedule(guild, data) {
  const existing = repo.current(guild.id, data.user_id);
  if (existing) return { absence: null, warning: t(guild.id, 'absence.error.already', { end: describe(guild.id, existing).end }) };
  if (data.ends_at <= Date.now()) return { absence: null, warning: t(guild.id, 'absence.error.alreadyOver') };
  const absence = repo.create({ ...data, guild_id: guild.id });
  bus.realtime(guild.id, 'form:absence', { id: absence.id, status: absence.status });
  if (absence.starts_at <= Date.now()) await start(guild, absence);
  return { absence: repo.find(absence.id), warning: null };
}

async function start(guild, absence) {
  if (!repo.transition(absence.id, 'scheduled', 'active')) return;
  const member = await guild.members.fetch(absence.user_id).catch(() => null);
  let problem = null;
  if (!member) problem = 'membro não está mais no servidor';
  else if (!guild.roles.cache.has(absence.role_id)) problem = 'o cargo de ausente foi apagado';
  else if (!member.roles.cache.has(absence.role_id)) {
    await member.roles.add(absence.role_id, `Ausência #${absence.id}`).catch((err) => { problem = err.message; });
  }
  if (problem) logger.warn(`Ausência #${absence.id}: não foi possível dar o cargo (${problem}).`);
  const days = describe(guild.id, absence);
  bus.realtime(guild.id, 'form:absence', { id: absence.id, status: 'active' });
  await logs.log(guild, 'forms', {
    title: t(guild.id, 'absence.log.started', { id: absence.id }),
    targetId: absence.user_id,
    summary: `<@${absence.user_id}> → <@&${absence.role_id}> (${days.start} – ${days.end})`,
    fields: problem ? [{ name: '⚠️', value: problem.slice(0, 1024) }] : [],
    data: { absenceId: absence.id },
  });
}

/**
 * Ends an absence: removes the role and sends the return message by DM.
 * @param {'active'|'scheduled'} from current status
 * @param {{ by?: string|null, notify?: boolean }} opts
 */
async function end(guild, absence, from = 'active', { by = null, notify = true } = {}) {
  const to = from === 'scheduled' ? 'cancelled' : 'ended';
  if (!repo.transition(absence.id, from, to, { by })) return false;
  const member = await guild.members.fetch(absence.user_id).catch(() => null);
  const problems = [];
  if (from === 'active' && member?.roles.cache.has(absence.role_id)) {
    await member.roles.remove(absence.role_id, `Fim da ausência #${absence.id}`).catch((err) => problems.push(`Cargo: ${err.message}`));
  }
  if (from === 'active' && notify && member) {
    const days = describe(guild.id, absence);
    const ctx = buildContext({ member, guild, extra: { inicio: days.start, retorno: days.end } });
    const embed = new EmbedBuilder().setColor(0x22c55e)
      .setTitle(t(guild.id, 'absence.dm.title', { server: guild.name }).slice(0, 256))
      .setDescription(apply(absence.return_message || DEFAULT_RETURN_MESSAGE, ctx).slice(0, 4000))
      .setTimestamp(new Date());
    await member.send({ embeds: [embed] }).catch(() => problems.push('DM: o membro não aceita mensagens privadas do bot'));
  }
  bus.realtime(guild.id, 'form:absence', { id: absence.id, status: to });
  await logs.log(guild, 'forms', {
    title: t(guild.id, to === 'cancelled' ? 'absence.log.cancelled' : 'absence.log.ended', { id: absence.id }),
    actorId: by || undefined,
    targetId: absence.user_id,
    summary: `<@${absence.user_id}> — <@&${absence.role_id}>`,
    fields: problems.length ? [{ name: '⚠️', value: problems.join('\n').slice(0, 1024) }] : [],
    data: { absenceId: absence.id },
  });
  return true;
}

/** Runs every 30 s: starts absences whose day has come and ends those whose return day has come. */
async function processDue(client) {
  for (const absence of repo.dueToStart()) {
    const guild = require('../bot/registry').findGuild(absence.guild_id);
    if (guild) await start(guild, absence);
  }
  for (const absence of repo.dueToEnd()) {
    const guild = require('../bot/registry').findGuild(absence.guild_id);
    if (guild) await end(guild, absence, 'active');
  }
}

module.exports = { readDates, describe, schedule, start, end, processDue, formatDay, timezoneOf, DEFAULT_RETURN_MESSAGE, MAX_DAYS };
