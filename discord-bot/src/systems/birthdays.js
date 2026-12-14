'use strict';

const settings = require('../services/settingsService');
const { birthdays: repo } = require('../database/repositories/community');
const logger = require('../utils/logger')('aniversarios');

/** Aniversários: avisa no dia (no fuso do servidor, a partir da hora escolhida) e dá um cargo por 24 h. */
function localNow(tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hour12: false })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour) % 24 };
}

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

function validDate(day, month, year = null) {
  if (!Number.isInteger(day) || !Number.isInteger(month) || month < 1 || month > 12 || day < 1) return false;
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > max) return false;
  if (year !== null && (year < 1900 || year > new Date().getFullYear())) return false;
  if (year !== null && month === 2 && day === 29 && !isLeap(year)) return false;
  return true;
}

async function processGuild(guild, now = null) {
  if (!settings.isEnabled(guild.id, 'birthdays')) return 0;
  const cfg = settings.get(guild.id, 'birthdays');
  const t = now || localNow(settings.get(guild.id, 'general').timezone);
  if (t.hour < cfg.hour) return 0;
  const today = repo.on(guild.id, t.month, t.day);
  // 29/02 é comemorado em 28/02 nos anos que não são bissextos.
  if (t.month === 2 && t.day === 28 && !isLeap(t.year)) today.push(...repo.on(guild.id, 2, 29));
  let sent = 0;
  for (const b of today) {
    if (b.announced_year === t.year) continue;
    const member = await guild.members.fetch(b.user_id).catch(() => null);
    if (!member) { repo.announced(guild.id, b.user_id, t.year, null); continue; }
    let roleUntil = null;
    if (cfg.roleId && guild.roles.cache.get(cfg.roleId)?.editable) {
      await member.roles.add(cfg.roleId, 'Aniversário').catch(() => null);
      roleUntil = Date.now() + 24 * 3600_000;
    }
    const channel = cfg.channel && guild.channels.cache.get(cfg.channel);
    if (channel?.isTextBased()) {
      const age = b.year ? t.year - b.year : null;
      const text = cfg.message.replaceAll('{user}', `<@${member.id}>`).replaceAll('{user.name}', member.displayName)
        .replaceAll('{age}', age ? String(age) : '').replaceAll('{server}', guild.name);
      await channel.send({ content: text.slice(0, 2000), allowedMentions: { users: [member.id] } }).catch((err) => logger.warn(err.message));
    }
    repo.announced(guild.id, b.user_id, t.year, roleUntil);
    sent++;
  }
  return sent;
}

async function tick(guilds, findGuild) {
  for (const guild of guilds) await processGuild(guild).catch((err) => logger.warn(err.message));
  for (const b of repo.expiredRoles(Date.now())) {
    const guild = findGuild(b.guild_id);
    const roleId = guild && settings.get(guild.id, 'birthdays').roleId;
    if (guild && roleId) {
      const member = await guild.members.fetch(b.user_id).catch(() => null);
      await member?.roles.remove(roleId, 'Fim do dia do aniversário').catch(() => null);
    }
    repo.clearRole(b.guild_id, b.user_id);
  }
}

function upcoming(guildId, tz, limit = 10) {
  const t = localNow(tz);
  const key = (m, d) => m * 100 + d;
  const todayKey = key(t.month, t.day);
  return repo.list(guildId).map((b) => ({ ...b, k: key(b.month, b.day) }))
    .sort((a, b) => ((a.k - todayKey + 1300) % 1300) - ((b.k - todayKey + 1300) % 1300))
    .slice(0, limit);
}

module.exports = { processGuild, tick, validDate, upcoming, localNow };
