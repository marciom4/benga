'use strict';

const { PermissionFlagsBits } = require('discord.js');
const { cases, warnings } = require('../database/repositories/moderation');
const moderation = require('../systems/moderation');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate, pagination, paged, str } = require('../utils/httpError');
const { id } = require('./ticketsController');

const ACTION_PERMISSION = {
  ban: PermissionFlagsBits.BanMembers,
  unban: PermissionFlagsBits.BanMembers,
  kick: PermissionFlagsBits.KickMembers,
  timeout: PermissionFlagsBits.ModerateMembers,
  untimeout: PermissionFlagsBits.ModerateMembers,
  warn: PermissionFlagsBits.ModerateMembers,
};

function listCases(req, res) {
  const p = pagination(req.query);
  const action = ['ban', 'unban', 'kick', 'timeout', 'untimeout', 'warn'].includes(req.query.action) ? req.query.action : undefined;
  res.json(paged(cases.list(req.guild.id, { action, search: str(req.query.search), ...p }), p));
}

function listWarnings(req, res) {
  const p = pagination(req.query);
  res.json(paged(warnings.list(req.guild.id, p), p));
}

function userHistory(req, res) {
  const { userId } = req.params;
  if (!/^\d{15,25}$/.test(userId)) throw new HttpError(400, 'ID inválido.');
  res.json({ cases: cases.list(req.guild.id, { userId, limit: 100 }).rows, warnings: warnings.active(req.guild.id, userId) });
}

function removeWarning(req, res) {
  const warning = moderation.removeWarning(req.guild, id(req.params.warningId), { id: req.actor.id, tag: req.actor.tag });
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'warning.remove', module: 'moderation', key: String(warning.id), oldValue: warning.reason });
  res.json({ ok: true });
}

async function action(req, res) {
  const data = validate(schemas.moderationAction, req.body);
  const member = req.access.member;
  // The dashboard user must hold the corresponding Discord permission (or a moderator role).
  const { hasModPermission } = require('../utils/permissions');
  if (!hasModPermission(member, ACTION_PERMISSION[data.action])) {
    throw new HttpError(403, 'Você não tem permissão no Discord para esta ação.');
  }
  const result = await moderation.execute(req.guild, data.action, {
    userId: data.user_id,
    moderator: { id: req.actor.id, tag: req.actor.tag },
    executorMember: member,
    reason: data.reason,
    duration: data.duration,
    deleteDays: data.delete_days || 0,
    source: 'dashboard',
  });
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `moderation.${data.action}`, module: 'moderation', key: data.user_id, newValue: data.reason || null });
  res.json(result);
}

module.exports = { listCases, listWarnings, userHistory, removeWarning, action };
