'use strict';

const { DateTime } = require('luxon');

const UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };

/**
 * Parses a duration like "10m", "1h30m", "2d", "45s". Returns milliseconds or null.
 */
function parseDuration(input) {
  if (input === undefined || input === null) return null;
  const str = String(input).trim().toLowerCase().replace(/\s+/g, '');
  if (!str) return null;
  if (/^\d+$/.test(str)) return Number(str) * UNITS.m; // bare number = minutes
  const re = /(\d+)(w|d|h|m|s)/g;
  let total = 0;
  let consumed = 0;
  let match;
  while ((match = re.exec(str))) {
    total += Number(match[1]) * UNITS[match[2]];
    consumed += match[0].length;
  }
  if (consumed !== str.length || total <= 0) return null;
  return total;
}

function formatDuration(ms, lang = 'pt-BR') {
  if (!ms || ms < 1000) return lang === 'en-US' ? '0 seconds' : '0 segundos';
  const labels = lang === 'en-US'
    ? { d: ['day', 'days'], h: ['hour', 'hours'], m: ['minute', 'minutes'], s: ['second', 'seconds'] }
    : { d: ['dia', 'dias'], h: ['hora', 'horas'], m: ['minuto', 'minutos'], s: ['segundo', 'segundos'] };
  const parts = [];
  let rest = Math.floor(ms / 1000);
  const d = Math.floor(rest / 86400); rest %= 86400;
  const h = Math.floor(rest / 3600); rest %= 3600;
  const m = Math.floor(rest / 60); const s = rest % 60;
  for (const [n, k] of [[d, 'd'], [h, 'h'], [m, 'm'], [s, 's']]) {
    if (n) parts.push(`${n} ${labels[k][n === 1 ? 0 : 1]}`);
  }
  return parts.slice(0, 3).join(', ');
}

function formatDate(ms, timezone = 'America/Sao_Paulo', lang = 'pt-BR') {
  const dt = DateTime.fromMillis(Number(ms)).setZone(timezone);
  if (!dt.isValid) return DateTime.fromMillis(Number(ms)).toFormat('dd/MM/yyyy HH:mm');
  return dt.setLocale(lang).toFormat(lang === 'en-US' ? 'MM/dd/yyyy hh:mm a' : 'dd/MM/yyyy HH:mm');
}

/** Converts a "YYYY-MM-DDTHH:mm" local time in the given zone to epoch ms. */
function localToEpoch(local, timezone) {
  const dt = DateTime.fromISO(local, { zone: timezone || 'UTC' });
  return dt.isValid ? dt.toMillis() : null;
}

function isValidTimezone(tz) {
  try {
    return DateTime.local().setZone(tz).isValid;
  } catch {
    return false;
  }
}

function dayKey(ms = Date.now(), timezone = 'UTC') {
  return DateTime.fromMillis(ms).setZone(timezone).toFormat('yyyy-MM-dd');
}

/** Discord relative / absolute timestamp markdown. */
/**
 * Reads a calendar day typed by a person: "15/12/2026", "15/12/26", "15/12", "15-12-2026", "hoje", "amanhã".
 * Without a year, the next occurrence on or after `notBefore` (a DateTime) is used.
 * @returns {import('luxon').DateTime|null} midnight of that day in `timezone`, or null if it is not a valid date.
 */
function parseDay(input, timezone = 'UTC', notBefore = null) {
  const text = String(input || '').trim().toLowerCase();
  const today = DateTime.now().setZone(timezone).startOf('day');
  if (['hoje', 'today'].includes(text)) return today;
  if (['amanha', 'amanhã', 'tomorrow'].includes(text)) return today.plus({ days: 1 });
  const m = text.match(/^(\d{1,2})\s*[/.\-]\s*(\d{1,2})(?:\s*[/.\-]\s*(\d{2}|\d{4}))?$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const make = (year) => DateTime.fromObject({ year, month, day }, { zone: timezone });
  if (m[3]) {
    const dt = make(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]));
    return dt.isValid ? dt.startOf('day') : null;
  }
  const floor = notBefore || today;
  let dt = make(floor.year);
  if (dt.isValid && dt < floor) dt = make(floor.year + 1);
  return dt.isValid ? dt.startOf('day') : null;
}

const discordTs = (ms, style = 'f') => `<t:${Math.floor(Number(ms) / 1000)}:${style}>`;

module.exports = { parseDuration, formatDuration, formatDate, localToEpoch, isValidTimezone, dayKey, discordTs, parseDay, UNITS };
