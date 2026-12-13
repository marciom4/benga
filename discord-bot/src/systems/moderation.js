'use strict';

const { mention, mentionWithTag, isUserId } = require('../utils/mention');

const { EmbedBuilder } = require('discord.js');
const { cases, warnings } = require('../database/repositories/moderation');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { t } = require('../utils/i18n');
const { parseDuration, formatDuration, discordTs } = require('../utils/time');
const { checkHierarchy } = require('../utils/permissions');
const logger = require('../utils/logger')('moderation');

const MAX_TIMEOUT = 28 * 86_400_000;

const ACTION_LOG_TYPE = { ban: 'ban', unban: 'ban', kick: 'kick', warn: 'warn', timeout: 'moderation', untimeout: 'moderation', unwarn: 'warn' };
const ACTION_COLOR = { ban: 0xb91c1c, unban: 0x22c55e, kick: 0xea580c, warn: 0xeab308, timeout: 0xf97316, untimeout: 0x22c55e, unwarn: 0x22c55e };

class ModerationError extends Error {
  constructor(key, vars) {
    super(key);
    this.key = key;
    this.vars = vars;
  }
}

const tagOf = (u) => (u ? (u.discriminator && u.discriminator !== '0' ? `${u.username}#${u.discriminator}` : u.username) : 'desconhecido');

async function notifyUser(guild, user, action, { reason, duration, caseNumber }) {
  if (!settings.get(guild.id, 'moderation').dmOnAction) return false;
  const lang = settings.get(guild.id, 'general').language;
  const appeal = settings.get(guild.id, 'moderation').appealMessage;
  const embed = new EmbedBuilder()
    .setColor(ACTION_COLOR[action] || 0x22c55e)
    .setTitle(t(lang, `mod.dm.title.${action}`, { server: guild.name }))
    .addFields(
      { name: t(lang, 'mod.field.reason'), value: reason || t(lang, 'mod.noReason') },
      ...(duration ? [{ name: t(lang, 'mod.field.duration'), value: formatDuration(duration, lang), inline: true }] : []),
      { name: t(lang, 'mod.field.case'), value: `#${caseNumber}`, inline: true },
    )
    .setTimestamp(new Date());
  if (guild.iconURL()) embed.setThumbnail(guild.iconURL());
  if (appeal && ['ban', 'kick', 'timeout', 'warn'].includes(action)) embed.addFields({ name: t(lang, 'mod.field.appeal'), value: appeal.slice(0, 1024) });
  try {
    await user.send({ embeds: [embed] });
    return true;
  } catch {
    return false; // DMs closed — that's fine
  }
}

async function logCase(guild, modCase, { user, moderator, extraFields = [] }) {
  const lang = settings.get(guild.id, 'general').language;
  stats.increment(guild.id, 'mod_actions');
  bus.realtime(guild.id, 'moderation:new', { case: modCase });
  await logs.log(guild, ACTION_LOG_TYPE[modCase.action] || 'moderation', {
    title: t(lang, `mod.log.title.${modCase.action}`) + ` • Caso #${modCase.case_number}`,
    color: ACTION_COLOR[modCase.action],
    actorId: modCase.moderator_id,
    targetId: modCase.user_id,
    summary: `${t(lang, `mod.log.title.${modCase.action}`)}: ${modCase.user_tag} (${modCase.user_id})`,
    thumbnail: user?.displayAvatarURL?.() || undefined,
    fields: [
      { name: t(lang, 'mod.field.user'), value: `<@${modCase.user_id}> \`${modCase.user_id}\``, inline: true },
      { name: t(lang, 'mod.field.moderator'), value: isUserId(modCase.moderator_id) ? `<@${modCase.moderator_id}>` : (moderator?.tag || 'Sistema'), inline: true },
      { name: t(lang, 'mod.field.date'), value: discordTs(modCase.created_at, 'F'), inline: true },
      ...(modCase.duration ? [{ name: t(lang, 'mod.field.duration'), value: formatDuration(modCase.duration, lang), inline: true }] : []),
      { name: t(lang, 'mod.field.reason'), value: modCase.reason || t(lang, 'mod.noReason') },
      ...extraFields,
    ],
    data: { case: modCase.case_number, action: modCase.action, reason: modCase.reason, source: modCase.source },
  });
}

/**
 * Executes a moderation action.
 * @param {import('discord.js').Guild} guild
 * @param {string} action ban|unban|kick|timeout|untimeout|warn
 * @param {object} opts { userId, moderator: {id, tag}, executorMember, reason, duration (string|ms), deleteDays, source }
 * @returns {Promise<{ case: object, dmSent: boolean, extra?: object }>}
 */
async function execute(guild, action, opts) {
  const { userId, moderator, executorMember, deleteDays = 0, source = 'command' } = opts;
  const reason = opts.reason?.trim() || null;
  const lang = settings.get(guild.id, 'general').language;
  if (settings.get(guild.id, 'moderation').requireReason && !reason && !['unban', 'untimeout'].includes(action)) {
    throw new ModerationError('mod.error.reasonRequired');
  }

  const auditReason = `${source === 'dashboard' ? '[Painel] ' : ''}${moderator?.tag || 'Sistema'}: ${reason || t(lang, 'mod.noReason')}`.slice(0, 512);
  const user = await guild.client.users.fetch(userId).catch(() => null);
  if (!user) throw new ModerationError('mod.error.userNotFound');
  const member = await guild.members.fetch(userId).catch(() => null);

  const requiresMember = ['kick', 'timeout', 'untimeout', 'warn'].includes(action);
  if (requiresMember && !member) throw new ModerationError('mod.error.notMember');
  if (member && ['ban', 'kick', 'timeout', 'warn'].includes(action)) {
    const problem = checkHierarchy(executorMember || null, member);
    if (problem) throw new ModerationError(problem);
  }

  let duration = null;
  if (action === 'timeout') {
    duration = typeof opts.duration === 'number' ? opts.duration : parseDuration(opts.duration);
    if (!duration || duration < 5000 || duration > MAX_TIMEOUT) throw new ModerationError('mod.error.invalidDuration');
  }

  const newCase = () => cases.create({
    guild_id: guild.id, action, user_id: user.id, user_tag: tagOf(user),
    moderator_id: moderator?.id, moderator_tag: moderator?.tag, reason, duration, source,
  });

  let modCase;
  let dmSent = false;
  const extra = {};

  switch (action) {
    case 'ban': {
      const existing = await guild.bans.fetch(user.id).catch(() => null);
      if (existing) throw new ModerationError('mod.error.alreadyBanned');
      modCase = newCase();
      if (member) dmSent = await notifyUser(guild, user, action, { reason, caseNumber: modCase.case_number });
      await guild.members.ban(user.id, { reason: auditReason, deleteMessageSeconds: Math.min(7, deleteDays) * 86400 });
      break;
    }
    case 'unban': {
      const existing = await guild.bans.fetch(user.id).catch(() => null);
      if (!existing) throw new ModerationError('mod.error.notBanned');
      await guild.members.unban(user.id, auditReason);
      modCase = newCase();
      break;
    }
    case 'kick': {
      modCase = newCase();
      dmSent = await notifyUser(guild, user, action, { reason, caseNumber: modCase.case_number });
      await member.kick(auditReason);
      break;
    }
    case 'timeout': {
      await member.timeout(duration, auditReason);
      modCase = newCase();
      dmSent = await notifyUser(guild, user, action, { reason, duration, caseNumber: modCase.case_number });
      break;
    }
    case 'untimeout': {
      if (!member.isCommunicationDisabled()) throw new ModerationError('mod.error.notTimedOut');
      await member.timeout(null, auditReason);
      modCase = newCase();
      break;
    }
    case 'warn': {
      modCase = newCase();
      warnings.create({ guild_id: guild.id, user_id: user.id, moderator_id: moderator?.id, reason, case_id: modCase.id });
      extra.totalWarnings = warnings.countActive(guild.id, user.id);
      dmSent = await notifyUser(guild, user, action, { reason, caseNumber: modCase.case_number });
      break;
    }
    default:
      throw new ModerationError('mod.error.unknownAction');
  }

  await logCase(guild, modCase, {
    user,
    moderator,
    extraFields: extra.totalWarnings ? [{ name: t(lang, 'mod.field.totalWarnings'), value: String(extra.totalWarnings), inline: true }] : [],
  });

  if (action === 'warn') {
    extra.automatic = await applyWarnThresholds(guild, user.id, extra.totalWarnings).catch((err) => {
      logger.warn('Falha ao aplicar punição automática', err.message);
      return null;
    });
  }

  return { case: modCase, dmSent, extra };
}

/** Applies automatic punishments configured for a given number of warnings. */
async function applyWarnThresholds(guild, userId, total) {
  const rule = settings.get(guild.id, 'moderation').warnThresholds.find((r) => r.count === total);
  if (!rule) return null;
  const lang = settings.get(guild.id, 'general').language;
  const me = guild.members.me;
  const result = await execute(guild, rule.action, {
    userId,
    moderator: { id: me.id, tag: me.user.username },
    executorMember: null,
    reason: t(lang, 'mod.autoReason', { count: total }),
    duration: rule.duration || '1h',
    source: 'auto',
  });
  return { action: rule.action, case: result.case.case_number };
}

/** Records an action performed outside the bot (e.g. a manual ban in Discord). */
async function recordExternal(guild, action, { user, executor, reason }) {
  const modCase = cases.create({
    guild_id: guild.id, action, user_id: user.id, user_tag: tagOf(user),
    moderator_id: executor?.id || null, moderator_tag: executor ? tagOf(executor) : null, reason: reason || null, source: 'external',
  });
  await logCase(guild, modCase, { user, moderator: executor });
  return modCase;
}

function removeWarning(guild, warningId, moderator) {
  const warning = warnings.find(guild.id, warningId);
  if (!warning || !warning.active) throw new ModerationError('mod.error.warningNotFound');
  warnings.remove(guild.id, warningId, moderator.id);
  const lang = settings.get(guild.id, 'general').language;
  logs.log(guild, 'warn', {
    title: t(lang, 'mod.log.title.unwarn'),
    color: ACTION_COLOR.unwarn,
    actorId: moderator.id,
    targetId: warning.user_id,
    summary: t(lang, 'mod.warningRemoved', { id: warningId, user: `<@${warning.user_id}>` }),
    fields: [
      { name: t(lang, 'mod.field.moderator'), value: mention(moderator), inline: true },
      { name: t(lang, 'mod.field.reason'), value: warning.reason || t(lang, 'mod.noReason') },
    ],
  });
  bus.realtime(guild.id, 'moderation:new', { warningRemoved: warningId });
  return warning;
}

module.exports = { execute, recordExternal, removeWarning, ModerationError, tagOf, MAX_TIMEOUT };
