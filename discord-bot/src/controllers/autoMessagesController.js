'use strict';

const { autoMessages: repo } = require('../database/repositories/autoMessages');
const auto = require('../systems/autoMessages');
const messages = require('../systems/messages');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate } = require('../utils/httpError');
const { id } = require('./ticketsController');

const MAX_PER_GUILD = 50;

const withInfo = (guildId, am) => am && ({ ...am, description: auto.describe(am.schedule) });

function list(req, res) {
  res.json({ rows: repo.list(req.guild.id).map((am) => withInfo(req.guild.id, am)), timezone: auto.timezoneOf(req.guild.id) });
}

function checkChannels(guild, ids) {
  for (const channelId of ids) {
    try { messages.resolveChannel(guild, channelId); } catch (err) { throw new HttpError(400, err.message); }
  }
}

function save(req, res) {
  const data = validate(schemas.autoMessage, req.body);
  const before = data.id ? repo.find(req.guild.id, data.id) : null;
  if (data.id && !before) throw new HttpError(404, 'Mensagem automática não encontrada.');
  if (!data.id && repo.count(req.guild.id) >= MAX_PER_GUILD) throw new HttpError(400, `Limite de ${MAX_PER_GUILD} mensagens automáticas por servidor.`);
  checkChannels(req.guild, data.channel_ids);
  if (data.schedule.type === 'weekly') data.schedule.times = [...new Set(data.schedule.times)].sort();
  const next = data.enabled ? auto.nextRun(data.schedule, auto.timezoneOf(req.guild.id)) : null;
  const saved = repo.save(req.guild.id, data, next, req.actor.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: data.id ? 'auto.update' : 'auto.create', module: 'messages', key: saved.name, oldValue: before || undefined, newValue: data });
  res.status(data.id ? 200 : 201).json(withInfo(req.guild.id, saved));
}

function load(req) {
  const am = repo.find(req.guild.id, id(req.params.autoId));
  if (!am) throw new HttpError(404, 'Mensagem automática não encontrada.');
  return am;
}

function toggle(req, res) {
  const am = load(req);
  const enabled = req.body?.enabled === true;
  const next = enabled ? auto.nextRun(am.schedule, auto.timezoneOf(req.guild.id)) : null;
  const saved = repo.setEnabled(req.guild.id, am.id, enabled, next);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: enabled ? 'auto.resume' : 'auto.pause', module: 'messages', key: am.name });
  res.json(withInfo(req.guild.id, saved));
}

async function runNow(req, res) {
  const am = load(req);
  checkChannels(req.guild, am.channel_ids);
  const { errors } = await auto.deliver(req.guild, am);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'auto.run', module: 'messages', key: am.name });
  if (errors.length === am.channel_ids.length) throw new HttpError(400, errors.join(' | '));
  res.json({ ok: true, errors, item: withInfo(req.guild.id, repo.find(req.guild.id, am.id)) });
}

function remove(req, res) {
  const am = load(req);
  repo.remove(req.guild.id, am.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'auto.delete', module: 'messages', key: am.name, oldValue: am });
  res.json({ ok: true });
}

module.exports = { list, save, toggle, runNow, remove };
