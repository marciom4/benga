'use strict';

const { forms: formRepo, responses } = require('../database/repositories/forms');
const forms = require('../systems/forms');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate, pagination, paged, str } = require('../utils/httpError');
const { id } = require('./ticketsController');

const STATUSES = ['received', 'pending', 'approved', 'rejected'];

function list(req, res) {
  res.json(formRepo.list(req.guild.id));
}

function save(req, res) {
  const data = validate(schemas.form, req.body);
  if (data.mode === 'notify') { data.approved_roles = []; data.removed_roles = []; }
  const before = data.id ? formRepo.find(req.guild.id, data.id) : null;
  if (data.id && !before) throw new HttpError(404, 'Formulário não encontrado.');
  const bad = forms.unmanageableRoles(req.guild, [...data.approved_roles, ...data.removed_roles]);
  if (bad.length) throw new HttpError(400, `O bot não consegue gerenciar estes cargos: ${bad.map((r) => req.guild.roles.cache.get(r)?.name || r).join(', ')}. Coloque o cargo do bot acima deles.`);
  const saved = formRepo.save(req.guild.id, data);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: data.id ? 'form.update' : 'form.create', module: 'forms', key: saved.name, oldValue: before || undefined, newValue: data });
  res.status(data.id ? 200 : 201).json(saved);
}

async function remove(req, res) {
  const form = formRepo.find(req.guild.id, id(req.params.formId));
  if (!form) throw new HttpError(404, 'Formulário não encontrado.');
  await forms.deletePanelMessage(req.guild, form);
  formRepo.remove(req.guild.id, form.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'form.delete', module: 'forms', key: form.name, oldValue: form });
  res.json({ ok: true });
}

async function publish(req, res) {
  let msg;
  try {
    msg = await forms.publishPanel(req.guild, id(req.params.formId));
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'form.publish', module: 'forms', key: req.params.formId });
  res.json({ ok: true, url: msg.url });
}

function listResponses(req, res) {
  const p = pagination(req.query);
  const status = STATUSES.includes(req.query.status) ? req.query.status : undefined;
  const formId = /^\d+$/.test(req.query.form || '') ? Number(req.query.form) : undefined;
  res.json({
    ...paged(responses.list(req.guild.id, { formId, status, search: str(req.query.search), ...p }), p),
    counts: responses.counts(req.guild.id, formId),
  });
}

async function decide(req, res) {
  const response = responses.find(id(req.params.responseId));
  if (!response || response.guild_id !== req.guild.id) throw new HttpError(404, 'Resposta não encontrada.');
  if (response.status !== 'pending') throw new HttpError(400, 'Esta resposta não está aguardando aprovação.');
  const data = validate(schemas.decision, req.body);
  const result = await forms.finalize(req.guild, response.id, data.status, { id: req.actor.id, tag: `${req.actor.tag} (painel)` }, data.reason || null);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `form.${data.status}`, module: 'forms', key: `${response.form_name} #${response.id}`, newValue: data.reason || null });
  res.json(result);
}

module.exports = { list, save, remove, publish, listResponses, decide };
