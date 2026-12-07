'use strict';

const { panels, temp } = require('../database/repositories/roles');
const roles = require('../systems/roles');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate } = require('../utils/httpError');
const { id } = require('./ticketsController');

function listPanels(req, res) {
  res.json(panels.list(req.guild.id));
}

function savePanel(req, res) {
  const data = validate(schemas.rolePanel, req.body);
  if (data.type === 'reactions' && data.roles.some((r) => !r.emoji)) throw new HttpError(400, 'Painéis por reação exigem um emoji para cada cargo.');
  const before = data.id ? panels.find(req.guild.id, data.id) : null;
  if (data.id && !before) throw new HttpError(404, 'Painel não encontrado.');
  const panel = panels.save(req.guild.id, data);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: data.id ? 'rolePanel.update' : 'rolePanel.create', module: 'roles', key: panel.name, oldValue: before || undefined, newValue: data });
  res.status(data.id ? 200 : 201).json(panel);
}

async function deletePanel(req, res) {
  const panel = panels.find(req.guild.id, id(req.params.panelId));
  if (!panel) throw new HttpError(404, 'Painel não encontrado.');
  await roles.deletePanelMessage(req.guild, panel);
  panels.remove(req.guild.id, panel.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'rolePanel.delete', module: 'roles', key: panel.name, oldValue: panel });
  res.json({ ok: true });
}

async function publishPanel(req, res) {
  let msg;
  try {
    msg = await roles.publishPanel(req.guild, id(req.params.panelId));
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'rolePanel.publish', module: 'roles', key: req.params.panelId });
  res.json({ ok: true, url: msg.url });
}

function listTemp(req, res) {
  res.json(temp.listActive(req.guild.id).map((r) => ({ ...r, role_name: req.guild.roles.cache.get(r.role_id)?.name || null })));
}

async function giveTemp(req, res) {
  const data = validate(schemas.tempRole, req.body);
  const role = req.guild.roles.cache.get(data.role_id);
  if (!role) throw new HttpError(404, 'Cargo não encontrado.');
  const member = req.access.member;
  if (member.id !== req.guild.ownerId && member.roles.highest.comparePositionTo(role) <= 0) {
    throw new HttpError(403, 'Você não pode atribuir um cargo igual ou acima do seu cargo mais alto.');
  }
  let record;
  try {
    record = await roles.giveTemporary(req.guild, { userId: data.user_id, roleId: data.role_id, duration: data.duration, actor: { id: req.actor.id, tag: req.actor.tag } });
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'tempRole.add', module: 'roles', key: `${data.user_id}:${role.name}`, newValue: data.duration });
  res.status(201).json(record);
}

async function removeTemp(req, res) {
  let record;
  try {
    record = await roles.removeTemporary(req.guild, id(req.params.recordId), { id: req.actor.id, tag: req.actor.tag });
  } catch (err) {
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'tempRole.remove', module: 'roles', key: `${record.user_id}:${record.role_id}` });
  res.json({ ok: true });
}

module.exports = { listPanels, savePanel, deletePanel, publishPanel, listTemp, giveTemp, removeTemp };
