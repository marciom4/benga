'use strict';

const { sent, templates, scheduled, announcements } = require('../database/repositories/messages');
const messages = require('../systems/messages');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { localToEpoch } = require('../utils/time');
const { HttpError, validate, pagination, paged } = require('../utils/httpError');
const { id } = require('./ticketsController');

const wrap = async (fn) => {
  try {
    return await fn();
  } catch (err) {
    if (err.name === 'DiscordAPIError' || err instanceof HttpError) throw err;
    throw new HttpError(400, err.message);
  }
};

async function send(req, res) {
  const data = validate(schemas.sendMessage, req.body);
  const msg = await wrap(() => messages.send(req.guild, data.channel_id, data.payload, { authorId: req.actor.id }));
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'message.send', module: 'messages', key: `#${msg.channel.name}`, newValue: { messageId: msg.id } });
  res.status(201).json({ ok: true, messageId: msg.id, url: msg.url });
}

function listSent(req, res) {
  const p = pagination(req.query);
  const result = sent.list(req.guild.id, p);
  result.rows = result.rows.map((r) => ({ ...r, channel_name: req.guild.channels.cache.get(r.channel_id)?.name || null }));
  res.json(paged(result, p));
}

async function load(req, res) {
  const data = validate(schemas.z.object({ channel_id: schemas.snowflake, message_id: schemas.snowflake }), req.body);
  res.json(await wrap(() => messages.loadBotMessage(req.guild, data.channel_id, data.message_id)));
}

async function edit(req, res) {
  const data = validate(schemas.z.object({ channel_id: schemas.snowflake, payload: schemas.messagePayload }), req.body);
  const messageId = req.params.messageId;
  if (!/^\d{15,25}$/.test(messageId)) throw new HttpError(400, 'ID de mensagem inválido.');
  const msg = await wrap(() => messages.edit(req.guild, data.channel_id, messageId, data.payload));
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'message.edit', module: 'messages', key: messageId, newValue: data.payload });
  res.json({ ok: true, url: msg.url });
}

async function deleteSent(req, res) {
  const record = sent.find(req.guild.id, id(req.params.sentId));
  if (!record) throw new HttpError(404, 'Registro não encontrado.');
  const channel = req.guild.channels.cache.get(record.channel_id);
  const msg = await channel?.messages?.fetch(record.message_id).catch(() => null);
  if (msg) await msg.delete();
  sent.remove(req.guild.id, record.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'message.delete', module: 'messages', key: record.message_id });
  res.json({ ok: true });
}

async function directMessage(req, res) {
  const data = validate(schemas.directMessage, req.body);
  await wrap(() => messages.sendDirect(req.guild, data.user_id, data.payload));
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'message.dm', module: 'messages', key: data.user_id });
  res.json({ ok: true });
}

// ───────────── Templates ─────────────

function listTemplates(req, res) {
  res.json(templates.list(req.guild.id));
}

function saveTemplate(req, res) {
  const data = validate(schemas.template, req.body);
  const existing = templates.findByName(req.guild.id, data.name);
  if (existing && existing.id !== data.id) throw new HttpError(409, 'Já existe um modelo com este nome.');
  if (data.id && !templates.find(req.guild.id, data.id)) throw new HttpError(404, 'Modelo não encontrado.');
  const tpl = templates.save(req.guild.id, data, req.actor.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: data.id ? 'template.update' : 'template.create', module: 'messages', key: tpl.name });
  res.status(data.id ? 200 : 201).json(tpl);
}

function deleteTemplate(req, res) {
  const tpl = templates.find(req.guild.id, id(req.params.templateId));
  if (!tpl) throw new HttpError(404, 'Modelo não encontrado.');
  templates.remove(req.guild.id, tpl.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'template.delete', module: 'messages', key: tpl.name });
  res.json({ ok: true });
}

// ───────────── Scheduling ─────────────

function parseRunAt(guildId, value) {
  const tz = settings.get(guildId, 'general').timezone;
  const runAt = localToEpoch(value, tz);
  if (!runAt) throw new HttpError(400, 'Data/hora inválida.');
  if (runAt < Date.now() + 30_000) throw new HttpError(400, 'Agende para pelo menos 1 minuto no futuro.');
  if (runAt > Date.now() + 366 * 86_400_000) throw new HttpError(400, 'Agendamentos podem ter no máximo 1 ano de antecedência.');
  return runAt;
}

function checkChannels(guild, ids) {
  for (const channelId of ids) messages.resolveChannel(guild, channelId);
}

function listScheduled(req, res) {
  const p = pagination(req.query, 50);
  const status = ['pending', 'done', 'failed', 'cancelled'].includes(req.query.status) ? req.query.status : undefined;
  res.json(paged(scheduled.list(req.guild.id, { status, ...p }), p));
}

function createScheduled(req, res) {
  const data = validate(schemas.scheduleMessage, req.body);
  wrapSync(() => checkChannels(req.guild, data.channel_ids));
  const job = scheduled.create({
    guild_id: req.guild.id, kind: 'message', channel_ids: data.channel_ids, payload: data.payload, mention: data.mention,
    run_at: parseRunAt(req.guild.id, data.run_at), repeat_minutes: data.repeat_minutes, created_by: req.actor.id,
  });
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'schedule.create', module: 'messages', key: String(job.id), newValue: { run_at: job.run_at, channels: data.channel_ids, repeat: data.repeat_minutes } });
  res.status(201).json(job);
}

function cancelScheduled(req, res) {
  const job = scheduled.find(req.guild.id, id(req.params.jobId));
  if (!job) throw new HttpError(404, 'Agendamento não encontrado.');
  if (!scheduled.cancel(req.guild.id, job.id)) throw new HttpError(400, 'Este agendamento não está pendente.');
  if (job.announcement_id) announcements.setStatus(job.announcement_id, 'cancelled');
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'schedule.cancel', module: 'messages', key: String(job.id) });
  res.json({ ok: true });
}

function wrapSync(fn) {
  try {
    return fn();
  } catch (err) {
    throw new HttpError(400, err.message);
  }
}

module.exports = {
  send, listSent, load, edit, deleteSent, directMessage, listTemplates, saveTemplate, deleteTemplate,
  listScheduled, createScheduled, cancelScheduled, parseRunAt, checkChannels, wrapSync,
};
