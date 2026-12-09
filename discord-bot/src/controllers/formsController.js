'use strict';

const { forms: formRepo, responses } = require('../database/repositories/forms');
const forms = require('../systems/forms');
const absenceSystem = require('../systems/absences');
const { absences } = require('../database/repositories/absences');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate, pagination, paged, str } = require('../utils/httpError');
const { id } = require('./ticketsController');

const STATUSES = ['received', 'pending', 'approved', 'rejected'];

const kindOf = (v) => (v === 'set' || v === 'form' ? v : undefined);

function list(req, res) {
  res.json(formRepo.list(req.guild.id, { kind: kindOf(req.query.kind) }));
}

/** Extra checks for a "set" form (member picks a role, staff approves, bot renames). */
function checkSet(guild, data) {
  const s = data.setup;
  data.mode = 'approval';
  data.absence = { enabled: false, role_id: null, start_question: 0, end_question: 1 };
  if (!s.options.length) throw new HttpError(400, 'Adicione pelo menos um cargo ao set.');
  const missing = s.options.filter((o) => !guild.roles.cache.has(o.role_id));
  if (missing.length) throw new HttpError(400, `Estes cargos do set não existem mais: ${missing.map((o) => o.label).join(', ')}.`);
  if (s.rename && !s.nickname_format.includes('{nome}')) throw new HttpError(400, 'O formato do apelido precisa ter {nome}.');
  const fixed = forms.setFieldCount(s);
  if (fixed + data.questions.length > 5) throw new HttpError(400, `O Discord aceita 5 campos por janela: o set já usa ${fixed}, então cabem no máximo ${5 - fixed} pergunta(s) extra(s).`);
}

function save(req, res) {
  const data = validate(schemas.form, req.body);
  const before = data.id ? formRepo.find(req.guild.id, data.id) : null;
  if (data.id && !before) throw new HttpError(404, 'Formulário não encontrado.');
  if (before) data.kind = before.kind;
  if (data.kind === 'set') checkSet(req.guild, data);
  else {
    data.setup = {};
    if (!data.questions.length) throw new HttpError(400, 'Adicione pelo menos uma pergunta.');
  }
  if (data.mode === 'notify') { data.approved_roles = []; data.removed_roles = []; }
  if (data.absence.enabled) {
    const a = data.absence;
    if (!a.role_id) throw new HttpError(400, 'Escolha o cargo de ausente.');
    if (a.start_question === a.end_question) throw new HttpError(400, 'A pergunta da data de início e a da data de retorno precisam ser diferentes.');
    if (a.start_question >= data.questions.length || a.end_question >= data.questions.length) throw new HttpError(400, 'As perguntas de data escolhidas não existem no formulário.');
    if (!req.guild.roles.cache.has(a.role_id)) throw new HttpError(400, 'O cargo de ausente não existe mais.');
  }
  const bad = forms.unmanageableRoles(req.guild, [...data.approved_roles, ...data.removed_roles, ...(data.absence.enabled ? [data.absence.role_id] : []),
    ...(data.kind === 'set' ? data.setup.options.map((o) => o.role_id) : [])]);
  if (bad.length) throw new HttpError(400, `O bot não consegue gerenciar estes cargos: ${bad.map((r) => req.guild.roles.cache.get(r)?.name || r).join(', ')}. Coloque o cargo do bot acima deles.`);
  const saved = formRepo.save(req.guild.id, data);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `${data.kind === 'set' ? 'set' : 'form'}.${data.id ? 'update' : 'create'}`, module: 'forms', key: saved.name, oldValue: before || undefined, newValue: data });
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
  const kind = kindOf(req.query.kind);
  res.json({
    ...paged(responses.list(req.guild.id, { formId, status, kind, search: str(req.query.search), ...p }), p),
    counts: responses.counts(req.guild.id, { formId, kind }),
  });
}

function recruiters(req, res) {
  res.json(responses.recruiters(req.guild.id, { limit: 15 }));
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

const ABSENCE_STATUSES = ['scheduled', 'active', 'ended', 'cancelled'];

function listAbsences(req, res) {
  const p = pagination(req.query);
  const status = ABSENCE_STATUSES.includes(req.query.status) ? req.query.status : undefined;
  res.json({ ...paged(absences.list(req.guild.id, { status, ...p }), p), counts: absences.counts(req.guild.id), timezone: absenceSystem.timezoneOf(req.guild.id) });
}

async function endAbsence(req, res) {
  const absence = absences.find(id(req.params.absenceId));
  if (!absence || absence.guild_id !== req.guild.id) throw new HttpError(404, 'Ausência não encontrada.');
  if (!['scheduled', 'active'].includes(absence.status)) throw new HttpError(400, 'Esta ausência já terminou.');
  const notify = req.body?.notify !== false;
  await absenceSystem.end(req.guild, absence, absence.status, { by: req.actor.id, notify });
  audit.record({ guildId: req.guild.id, actor: req.actor, action: absence.status === 'active' ? 'absence.end' : 'absence.cancel', module: 'forms', key: `#${absence.id} <@${absence.user_id}>` });
  res.json(absences.find(absence.id));
}

module.exports = { list, save, remove, publish, listResponses, decide, listAbsences, endAbsence, recruiters };
