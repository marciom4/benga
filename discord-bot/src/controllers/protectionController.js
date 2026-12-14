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

module.exports = { status, events, stopRaid, testAutomod, publishVerification };
