'use strict';

const {
  ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, UserSelectMenuBuilder, PermissionFlagsBits,
} = require('discord.js');

/**
 * "Set": a form where the member types their name (and in-game ID), picks a role and who recruited them.
 * Once approved, the bot gives the chosen role and renames the member, e.g. "PRO | Nome".
 */

const NICK_MAX = 32;
const DEFAULTS = {
  options: [], rename: true, nickname_format: '{tag} | {nome}', name_label: 'Nome', name_max: 24,
  id_enabled: true, id_label: 'ID', id_numeric: true, role_label: 'Cargo',
  recruiter_enabled: true, recruiter_required: true, recruiter_label: 'Quem te recrutou?', remove_other_options: true,
};

const setupOf = (form) => ({ ...DEFAULTS, ...(form?.setup || {}) });

/** Fields the set itself puts in the modal (name, role, and optionally ID and recruiter). */
function setFieldCount(setup) {
  const s = { ...DEFAULTS, ...setup };
  return 2 + (s.id_enabled ? 1 : 0) + (s.recruiter_enabled ? 1 : 0);
}

const SEPARATORS = /^[\s|•·:\-–—/]+|[\s|•·:\-–—/]+$/g;

/** Fills the nickname format and keeps it within Discord's 32 characters by shortening the name. */
function buildNickname(format, { tag, name, id }) {
  const fill = (n) => String(format || DEFAULTS.nickname_format)
    .replace(/\{tag\}/gi, tag || '')
    .replace(/\{(nome|name)\}/gi, n)
    .replace(/\{id\}/gi, id || '')
    .replace(/\[\s*\]|\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(SEPARATORS, '')
    .trim();
  let nick = fill(name);
  if (nick.length > NICK_MAX) {
    const shorter = name.slice(0, Math.max(1, name.length - (nick.length - NICK_MAX))).trim();
    nick = fill(shorter);
  }
  return nick.slice(0, NICK_MAX);
}

function cleanName(value) {
  return String(value || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildModal(guildId, form, title) {
  const s = setupOf(form);
  const modal = new ModalBuilder().setCustomId(`fm:submit:${form.id}`).setTitle(title.slice(0, 45));
  const labels = [];
  labels.push(new LabelBuilder().setLabel(s.name_label.slice(0, 45)).setTextInputComponent(
    new TextInputBuilder().setCustomId('set_name').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(2).setMaxLength(s.name_max),
  ));
  if (s.id_enabled) {
    labels.push(new LabelBuilder().setLabel(s.id_label.slice(0, 45)).setTextInputComponent(
      new TextInputBuilder().setCustomId('set_id').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20)
        .setPlaceholder(s.id_numeric ? 'Somente números' : ''),
    ));
  }
  const select = new StringSelectMenuBuilder().setCustomId('set_role').setMinValues(1).setMaxValues(1).setRequired(true)
    .setPlaceholder('Escolha seu cargo')
    .addOptions(s.options.slice(0, 25).map((o, i) => {
      const opt = { label: o.label.slice(0, 100), value: String(i) };
      if (o.description) opt.description = o.description.slice(0, 100);
      // Discord rejects the whole modal over one invalid emoji, so only send what looks like a real one.
      if (o.emoji && (/^<a?:\w{2,32}:\d{15,25}>$/.test(o.emoji) || /^(\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)/u.test(o.emoji))) opt.emoji = o.emoji;
      return opt;
    }));
  labels.push(new LabelBuilder().setLabel(s.role_label.slice(0, 45)).setStringSelectMenuComponent(select));
  if (s.recruiter_enabled) {
    const users = new UserSelectMenuBuilder().setCustomId('set_recruiter').setMaxValues(1)
      .setMinValues(s.recruiter_required ? 1 : 0).setRequired(!!s.recruiter_required).setPlaceholder('Procure pelo nome');
    labels.push(new LabelBuilder().setLabel(s.recruiter_label.slice(0, 45)).setUserSelectMenuComponent(users));
  }
  form.questions.slice(0, 5 - labels.length).forEach((q, i) => {
    const max = Math.min(4000, q.max_length || 400);
    const input = new TextInputBuilder().setCustomId(`q${i}`)
      .setStyle(q.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(!!q.required).setMaxLength(max);
    if (q.min_length) input.setMinLength(Math.min(q.min_length, max));
    if (q.placeholder) input.setPlaceholder(q.placeholder.slice(0, 100));
    labels.push(new LabelBuilder().setLabel(q.label.slice(0, 45)).setTextInputComponent(input));
  });
  return modal.addLabelComponents(labels);
}

/**
 * Reads a submitted set modal.
 * @returns {{ ok: true, answers: object[], set: object } | { ok: false, key: string, vars?: object }}
 */
function readSubmission(interaction, form) {
  const s = setupOf(form);
  const text = (id) => { try { return interaction.fields.getTextInputValue(id) || ''; } catch { return ''; } };
  const name = cleanName(text('set_name')).slice(0, s.name_max);
  if (name.length < 2) return { ok: false, key: 'set.error.name' };
  const gameId = s.id_enabled ? text('set_id').trim() : '';
  if (s.id_enabled && !gameId) return { ok: false, key: 'set.error.id' };
  if (s.id_enabled && s.id_numeric && !/^\d+$/.test(gameId)) return { ok: false, key: 'set.error.idNumeric', vars: { value: gameId.slice(0, 40) } };

  let picked = [];
  try { picked = interaction.fields.getStringSelectValues('set_role') || []; } catch { /* missing */ }
  const index = Number(picked[0]);
  const option = Number.isInteger(index) ? s.options[index] : null;
  if (!option) return { ok: false, key: 'set.error.option' };

  let recruiter = null;
  if (s.recruiter_enabled) {
    let users = null;
    try { users = interaction.fields.getSelectedUsers('set_recruiter'); } catch { /* none picked */ }
    recruiter = users?.first?.() || null;
    if (!recruiter && s.recruiter_required) return { ok: false, key: 'set.error.recruiter' };
    if (recruiter?.id === interaction.user.id) return { ok: false, key: 'set.error.self' };
    if (recruiter?.bot) return { ok: false, key: 'set.error.bot' };
  }

  const extra = form.questions.slice(0, 5 - setFieldCount(s)).map((q, i) => ({ question: q.label, answer: text(`q${i}`).trim() || '—' }));
  const answers = [
    { question: s.name_label, answer: name },
    ...(s.id_enabled ? [{ question: s.id_label, answer: gameId }] : []),
    { question: s.role_label, answer: option.label },
    ...(s.recruiter_enabled ? [{ question: s.recruiter_label, answer: recruiter ? `@${recruiter.username} (${recruiter.id})` : '—' }] : []),
    ...extra,
  ];
  const set = {
    fixed: answers.length - extra.length, name, game_id: gameId || null, option_index: index, option_label: option.label, tag: option.tag || '', role_id: option.role_id,
    recruiter_id: recruiter?.id || null, recruiter_tag: recruiter?.username || null,
    nickname: s.rename ? buildNickname(s.nickname_format, { tag: option.tag, name, id: gameId }) : null,
  };
  return { ok: true, answers, set };
}

/** Why the bot cannot rename this member, or null. */
function renameProblem(guild, member) {
  const me = guild.members.me;
  if (member.id === guild.ownerId) return 'o dono do servidor não pode ter o apelido alterado por bots (o Discord não permite)';
  if (!me?.permissions.has(PermissionFlagsBits.ManageNicknames)) return 'o bot não tem a permissão "Gerenciar apelidos"';
  if (me.roles.highest.comparePositionTo(member.roles.highest) <= 0) return 'o cargo mais alto do membro está acima (ou no mesmo nível) do cargo do bot';
  return null;
}

/** Roles and nickname applied when a set is approved. */
function approvalPlan(form, member, set) {
  const s = setupOf(form);
  const add = set.role_id ? [set.role_id] : [];
  const remove = s.remove_other_options
    ? s.options.map((o) => o.role_id).filter((r) => r !== set.role_id && member.roles.cache.has(r))
    : [];
  const option = s.options[set.option_index]?.role_id === set.role_id ? s.options[set.option_index] : null;
  const nickname = s.rename ? buildNickname(s.nickname_format, { tag: option ? option.tag : set.tag, name: set.name, id: set.game_id }) : null;
  return { add, remove, nickname };
}

/** Problems that would stop the set from working, checked before publishing. */
function publishProblems(guild, form) {
  const s = setupOf(form);
  const problems = [];
  if (!s.options.length) problems.push('Adicione pelo menos um cargo ao set.');
  const missing = s.options.filter((o) => !guild.roles.cache.has(o.role_id));
  if (missing.length) problems.push(`Estes cargos do set não existem mais: ${missing.map((o) => o.label).join(', ')}.`);
  if (s.rename && !guild.members.me?.permissions.has(PermissionFlagsBits.ManageNicknames)) problems.push('Dê ao bot a permissão "Gerenciar apelidos" para ele poder renomear os membros.');
  return problems;
}

module.exports = { DEFAULTS, setupOf, setFieldCount, buildNickname, buildModal, readSubmission, renameProblem, approvalPlan, publishProblems };
