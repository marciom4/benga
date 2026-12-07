'use strict';

const { dashboardPermissions } = require('../database/repositories/guilds');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate } = require('../utils/httpError');

function list(req, res) {
  res.json(dashboardPermissions.list(req.guild.id).map((p) => ({ ...p, role_name: req.guild.roles.cache.get(p.role_id)?.name || null })));
}

function save(req, res) {
  const data = validate(schemas.permissionEntry, req.body);
  if (!req.guild.roles.cache.has(data.role_id)) throw new HttpError(404, 'Cargo não encontrado.');
  if (data.role_id === req.guild.id) throw new HttpError(400, 'Não é permitido conceder acesso ao painel para @everyone.');
  const before = dashboardPermissions.list(req.guild.id).find((p) => p.role_id === data.role_id);
  dashboardPermissions.set(req.guild.id, data.role_id, data.modules);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'permissions.set', module: 'permissions', key: req.guild.roles.cache.get(data.role_id).name, oldValue: before?.modules, newValue: data.modules });
  res.json({ ok: true });
}

function remove(req, res) {
  const { roleId } = req.params;
  if (!/^\d{15,25}$/.test(roleId)) throw new HttpError(400, 'ID inválido.');
  const before = dashboardPermissions.list(req.guild.id).find((p) => p.role_id === roleId);
  if (!dashboardPermissions.remove(req.guild.id, roleId)) throw new HttpError(404, 'Permissão não encontrada.');
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'permissions.remove', module: 'permissions', key: req.guild.roles.cache.get(roleId)?.name || roleId, oldValue: before?.modules });
  res.json({ ok: true });
}

module.exports = { list, save, remove };
