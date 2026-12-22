'use strict';

const { PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { eventLogs } = require('../database/repositories/logs');
const statsRepo = require('../database/repositories/stats');
const antiraid = require('../systems/antiraid');
const automod = require('../systems/automod');
const verification = require('../systems/verification');
const { HttpError } = require('../utils/httpError');
const { dayKey } = require('../utils/time');

/** Situação da proteção: módulos ligados, modo raid, permissões do bot e números. */
function status(req, res) {
  const g = req.guild;
  const me = g.members.me;
  const tz = settings.get(g.id, 'general').timezone;
  const from = dayKey(Date.now() - 6 * 86_400_000, tz);
  const week = statsRepo.range(g.id, from).reduce((n, r) => n + (r.automod || 0), 0);
  const perms = {
    ManageMessages: me.permissions.has(PermissionFlagsBits.ManageMessages),
    ModerateMembers: me.permissions.has(PermissionFlagsBits.ModerateMembers),
    KickMembers: me.permissions.has(PermissionFlagsBits.KickMembers),
    BanMembers: me.permissions.has(PermissionFlagsBits.BanMembers),
    ManageRoles: me.permissions.has(PermissionFlagsBits.ManageRoles),
    ManageChannels: me.permissions.has(PermissionFlagsBits.ManageChannels),
    ViewAuditLog: me.permissions.has(PermissionFlagsBits.ViewAuditLog),
    ManageGuild: me.permissions.has(PermissionFlagsBits.ManageGuild),
  };
  const modules = settings.get(g.id, 'modules');
  res.json({
    modules: { automod: !!modules.automod, antiraid: !!modules.antiraid, antinuke: !!modules.antinuke, verification: !!modules.verification },
    raid: antiraid.status(g.id),
    lockdown: settings.get(g.id, 'antiraid').lockdown,
    automodWeek: week,
    perms,
    botRolePosition: me.roles.highest.position,
    rolesCount: g.roles.cache.size,
  });
}

function events(req, res) {
  const { rows } = eventLogs.list(req.guild.id, { type: 'protection', limit: 50 });
  res.json({ rows: rows.map((r) => ({ id: r.id, title: r.data?.title || 'Proteção', summary: r.summary, fields: r.data?.fields || [], target_id: r.target_id, created_at: r.created_at })) });
}

async function stopRaid(req, res) {
  const stopped = await antiraid.stopRaid(req.guild, req.actor.tag);
  if (!stopped) throw new HttpError(400, 'O modo raid não está ligado.');
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'antiraid.stop', module: 'protection' });
  res.json({ ok: true });
}

/** Testa um texto contra o automod salvo, sem punir ninguém. */
function testAutomod(req, res) {
  const text = String(req.body?.text || '').slice(0, 2000);
  if (!text.trim()) throw new HttpError(400, 'Digite uma mensagem para testar.');
  const cfg = settings.get(req.guild.id, 'automod');
  const mentionCount = (text.match(/<@[!&]?\d+>|@everyone|@here/g) || []).length;
  const hit = automod.check(cfg, text, [], { mentionCount });
  res.json(hit ? { blocked: true, rule: hit.rule, label: automod.RULE_LABEL[hit.rule], detail: hit.detail, action: cfg[hit.rule].action } : { blocked: false });
}

async function publishVerification(req, res) {
  let msg;
  try {
    msg = await verification.publishPanel(req.guild);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'verification.publish', module: 'protection' });
  res.json({ ok: true, url: msg.url });
}

async function lockdown(req, res) {
  const lock = req.body?.lock !== false;
  try {
    const n = lock ? await antiraid.lockdown(req.guild, req.actor.tag) : await antiraid.unlockdown(req.guild, req.actor.tag);
    audit.record({ guildId: req.guild.id, actor: req.actor, action: lock ? 'antiraid.lockdown' : 'antiraid.unlock', module: 'protection' });
    res.json({ ok: true, channels: lock ? n : undefined });
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
}

/** Níveis prontos de segurança: liga e ajusta automod, anti-raid e anti-nuke de uma vez. */
const PRESETS = {
  basico: {
    modules: { automod: true, antinuke: true },
    automod: { spam: { enabled: true, messages: 6, seconds: 5, action: 'timeout' }, duplicates: { enabled: true, count: 4, action: 'delete' }, invites: { enabled: true, action: 'delete' }, mentions: { enabled: true, max: 5, action: 'timeout' }, scam: { enabled: true, action: 'timeout' } },
    antinuke: { limit: 3, seconds: 10, punishment: 'strip', watchChannelDelete: true, watchRoleDelete: true, watchBans: true, watchKicks: true, watchWebhooks: true, blockBots: true, watchDangerousPerms: true },
  },
  forte: {
    modules: { automod: true, antiraid: true, antinuke: true },
    automod: { spam: { enabled: true, messages: 5, seconds: 5, action: 'timeout' }, duplicates: { enabled: true, count: 3, action: 'delete' }, invites: { enabled: true, action: 'delete' }, mentions: { enabled: true, max: 4, action: 'timeout' }, scam: { enabled: true, action: 'ban' }, newlines: { enabled: true, max: 20, action: 'delete' } },
    antiraid: { joinLimit: 10, joinSeconds: 15, raidAction: 'timeout', raidMinutes: 15, lockChannels: false, minAccountAgeDays: 3, youngAccountAction: 'timeout', noAvatarAction: 'none' },
    antinuke: { limit: 3, seconds: 10, punishment: 'strip', watchChannelDelete: true, watchRoleDelete: true, watchBans: true, watchKicks: true, watchWebhooks: true, watchChannelCreate: true, blockBots: true, watchDangerousPerms: true },
  },
  maximo: {
    modules: { automod: true, antiraid: true, antinuke: true },
    automod: { spam: { enabled: true, messages: 4, seconds: 5, action: 'timeout' }, duplicates: { enabled: true, count: 3, action: 'timeout' }, invites: { enabled: true, action: 'timeout' }, mentions: { enabled: true, max: 3, action: 'timeout' }, scam: { enabled: true, action: 'ban' }, newlines: { enabled: true, max: 15, action: 'delete' }, caps: { enabled: true, percent: 70, minLength: 12, action: 'delete' } },
    antiraid: { joinLimit: 6, joinSeconds: 15, raidAction: 'kick', raidMinutes: 30, lockChannels: true, minAccountAgeDays: 7, youngAccountAction: 'kick', noAvatarAction: 'timeout' },
    antinuke: { limit: 2, seconds: 15, punishment: 'strip', watchChannelDelete: true, watchRoleDelete: true, watchBans: true, watchKicks: true, watchWebhooks: true, watchChannelCreate: true, blockBots: true, watchDangerousPerms: true },
  },
};

function preset(req, res) {
  const p = PRESETS[String(req.body?.level || '')];
  if (!p) throw new HttpError(400, 'Nível inválido.');
  const g = req.guild.id;
  settings.update(g, 'modules', { ...settings.get(g, 'modules'), ...p.modules }, req.actor);
  for (const m of ['automod', 'antiraid', 'antinuke']) {
    if (!p[m]) continue;
    const cur = settings.get(g, m);
    const merged = { ...cur };
    for (const [k, v] of Object.entries(p[m])) merged[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...cur[k], ...v } : v;
    settings.update(g, m, merged, req.actor);
  }
  audit.record({ guildId: g, actor: req.actor, action: 'protection.preset', module: 'protection', newValue: req.body.level });
  res.json({ ok: true });
}

module.exports = { status, events, stopRaid, testAutomod, publishVerification, lockdown, preset };
