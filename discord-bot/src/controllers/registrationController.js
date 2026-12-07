'use strict';

const { questions, registrations } = require('../database/repositories/registrations');
const registration = require('../systems/registration');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate, pagination, paged, str } = require('../utils/httpError');
const { id } = require('./ticketsController');

function getQuestions(req, res) {
  res.json(questions.list(req.guild.id));
}

function saveQuestions(req, res) {
  const before = questions.list(req.guild.id);
  const list = validate(schemas.registrationQuestions, req.body?.questions);
  const saved = questions.replaceAll(req.guild.id, list);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'registration.questions', module: 'registration', key: 'questions', oldValue: before.map((q) => q.label), newValue: saved.map((q) => q.label) });
  res.json(saved);
}

function list(req, res) {
  const p = pagination(req.query);
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : undefined;
  res.json({ ...paged(registrations.list(req.guild.id, { status, search: str(req.query.search), ...p }), p), counts: registrations.counts(req.guild.id) });
}

async function decide(req, res) {
  const reg = registrations.find(id(req.params.registrationId));
  if (!reg || reg.guild_id !== req.guild.id) throw new HttpError(404, 'Registro não encontrado.');
  if (reg.status !== 'pending') throw new HttpError(400, 'Este registro já foi analisado.');
  const data = validate(schemas.decision, req.body);
  const result = await registration.finalize(req.guild, reg.id, data.status, { id: req.actor.id, tag: `${req.actor.tag} (painel)` }, data.reason || null);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `registration.${data.status}`, module: 'registration', key: `#${reg.id}`, newValue: data.reason || null });
  res.json(result);
}

async function publish(req, res) {
  let msg;
  try {
    msg = await registration.publishPanel(req.guild);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'registration.publish', module: 'registration' });
  res.json({ ok: true, url: msg.url });
}

module.exports = { getQuestions, saveQuestions, list, decide, publish };
