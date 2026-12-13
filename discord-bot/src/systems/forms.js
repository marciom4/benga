'use strict';

const { mention, mentionWithTag, isUserId } = require('../utils/mention');

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const { forms: formRepo, responses: repo } = require('../database/repositories/forms');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const absences = require('./absences');
const setSystem = require('./set');
const { absences: absenceRepo } = require('../database/repositories/absences');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { t } = require('../utils/i18n');
const { discordTs } = require('../utils/time');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('forms');

const STATUS_COLOR = { received: 0x3b82f6, pending: 0xf59e0b, approved: 0x22c55e, rejected: 0xef4444 };
const ephemeralError = (interaction, key, vars) => interaction.reply({ embeds: [quick.error(t(interaction.guildId, key, vars))], flags: MessageFlags.Ephemeral });

/** Roles the bot cannot give or remove (above the bot's highest role, or managed). */
function unmanageableRoles(guild, ids) {
  const me = guild.members.me;
  return ids.filter((id) => {
    const role = guild.roles.cache.get(id);
    return role && (role.managed || !me || me.roles.highest.comparePositionTo(role) <= 0);
  });
}

// ───────────────────────────── Panel ─────────────────────────────

function buildPanelMessage(guild, form) {
  const button = new ButtonBuilder().setCustomId(`fm:open:${form.id}`)
    .setLabel((form.button.label || 'Preencher formulário').slice(0, 80))
    .setStyle(ButtonStyle[form.button.style] || ButtonStyle.Primary);
  if (form.button.emoji) {
    try { button.setEmoji(form.button.emoji); } catch { /* ignore invalid emoji */ }
  }
  return buildMessage(form.message, buildContext({ guild }), { components: [new ActionRowBuilder().addComponents(button)] });
}

async function publishPanel(guild, formId) {
  const form = formRepo.find(guild.id, formId);
  if (!form) throw new Error('Formulário não encontrado.');
  if (!form.channel_id) throw new Error('Defina o canal onde a mensagem do formulário será publicada.');
  if (form.kind === 'set') {
    const problems = setSystem.publishProblems(guild, form);
    if (problems.length) throw new Error(problems.join(' '));
  } else if (!form.questions.length) throw new Error('Adicione pelo menos uma pergunta.');
  if (!form.review_channel_id) throw new Error('Defina o canal da equipe, onde as respostas chegam.');
  const bad = unmanageableRoles(guild, [...form.approved_roles, ...form.removed_roles, ...(form.kind === 'set' ? setSystem.setupOf(form).options.map((o) => o.role_id) : [])]);
  if (bad.length) throw new Error(`O bot não consegue gerenciar estes cargos (estão acima do cargo do bot ou são de integração): ${bad.map((id) => guild.roles.cache.get(id)?.name || id).join(', ')}`);
  const channel = guild.channels.cache.get(form.channel_id);
  if (!channel?.isTextBased()) throw new Error('Canal inválido ou inacessível.');
  const payload = buildPanelMessage(guild, form);

  if (form.message_id) {
    const existing = await channel.messages.fetch(form.message_id).catch(() => null);
    if (existing) return existing.edit(payload);
  }
  const msg = await channel.send(payload);
  formRepo.setMessage(form.id, channel.id, msg.id);
  return msg;
}

async function deletePanelMessage(guild, form) {
  if (!form?.channel_id || !form.message_id) return;
  const channel = guild.channels.cache.get(form.channel_id);
  const msg = await channel?.messages?.fetch(form.message_id).catch(() => null);
  await msg?.delete().catch(() => null);
}

// ───────────────────────────── Filling in ─────────────────────────────

/** Returns [translation key, vars] if the member cannot fill in the form now. */
function checkCanSubmit(form, member) {
  if (!form || !form.enabled) return ['form.error.closed'];
  if (!settings.isEnabled(member.guild.id, 'forms')) return ['form.error.closed'];
  if (form.kind === 'set' ? !setSystem.setupOf(form).options.length : !form.questions.length) return ['form.error.closed'];
  const last = repo.latestForUser(form.id, member.id);
  if (last?.status === 'pending') return ['form.error.pending'];
  if (last && form.cooldown_minutes) {
    const until = last.created_at + form.cooldown_minutes * 60_000;
    if (Date.now() < until) return ['form.error.cooldown', { time: discordTs(until, 'R') }];
  }
  if (form.absence?.enabled) {
    const current = absenceRepo.current(member.guild.id, member.id);
    if (current) return ['absence.error.already', { end: absences.describe(member.guild.id, current).end }];
  }
  return null;
}

function buildModal(guildId, form) {
  if (form.kind === 'set') return setSystem.buildModal(guildId, form, form.modal_title || form.name || t(guildId, 'set.modalTitle'));
  const modal = new ModalBuilder().setCustomId(`fm:submit:${form.id}`)
    .setTitle((form.modal_title || form.name || t(guildId, 'form.modalTitle')).slice(0, 45));
  form.questions.slice(0, 5).forEach((q, i) => {
    const max = Math.min(4000, q.max_length || 400);
    const input = new TextInputBuilder().setCustomId(`q${i}`).setLabel(q.label.slice(0, 45))
      .setStyle(q.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(!!q.required).setMaxLength(max);
    if (q.min_length) input.setMinLength(Math.min(q.min_length, max));
    if (q.placeholder) input.setPlaceholder(q.placeholder.slice(0, 100));
    modal.addComponents(new ActionRowBuilder().addComponents(input));
  });
  return modal;
}

async function handleOpen(interaction, formId) {
  const form = formRepo.find(interaction.guildId, Number(formId));
  const problem = checkCanSubmit(form, interaction.member);
  if (problem) return ephemeralError(interaction, ...problem);
  return interaction.showModal(buildModal(interaction.guildId, form));
}

async function handleSubmit(interaction, formId) {
  const guildId = interaction.guildId;
  const form = formRepo.find(guildId, Number(formId));
  const problem = checkCanSubmit(form, interaction.member);
  if (problem) return ephemeralError(interaction, ...problem);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  if (form.kind === 'set') {
    const read = setSystem.readSubmission(interaction, form);
    if (!read.ok) return interaction.editReply({ embeds: [quick.error(t(guildId, read.key, read.vars))] });
    try {
      await submit(interaction.guild, interaction.member, form, read.answers, { set: read.set });
      const key = read.set.nickname ? 'set.submittedNick' : 'set.submitted';
      return interaction.editReply({ embeds: [quick.success(t(guildId, key, { role: read.set.option_label, nick: read.set.nickname }))] });
    } catch (err) {
      logger.error('Erro ao enviar set', err);
      return interaction.editReply({ embeds: [quick.error(err.message)] });
    }
  }

  const answers = form.questions.slice(0, 5).map((q, i) => {
    let value = '';
    try { value = interaction.fields.getTextInputValue(`q${i}`)?.trim() || ''; } catch { /* question changed meanwhile */ }
    return { question: q.label, answer: value || '—' };
  });
  let meta = {};
  if (form.absence?.enabled) {
    const dates = absences.readDates(guildId, form, answers);
    if (!dates.ok) {
      // Show what was typed, so the member can copy it and try again.
      const typed = answers.map((a) => `**${a.question}**\n${a.answer}`).join('\n\n').slice(0, 3000);
      return interaction.editReply({ embeds: [quick.error(`${t(guildId, dates.key, dates.vars)}\n\n${t(guildId, 'absence.error.yourAnswers')}\n${typed}`)] });
    }
    meta = {
      absence: {
        starts_at: dates.starts_at, ends_at: dates.ends_at, role_id: form.absence.role_id, return_message: form.absence.return_message || null,
        start_index: form.absence.start_question, end_index: form.absence.end_question,
      },
    };
  }
  try {
    const response = await submit(interaction.guild, interaction.member, form, answers, meta);
    if (meta.absence) {
      const days = absences.describe(guildId, meta.absence);
      const key = form.mode === 'approval' ? 'absence.submittedApproval' : (response.absenceWarning ? null : 'absence.submitted');
      if (key) return interaction.editReply({ embeds: [quick.success(t(guildId, key, days))] });
      return interaction.editReply({ embeds: [quick.warning(response.absenceWarning)] });
    }
    return interaction.editReply({ embeds: [quick.success(t(guildId, form.mode === 'approval' ? 'form.submittedApproval' : 'form.submitted'))] });
  } catch (err) {
    logger.error('Erro ao enviar formulário', err);
    return interaction.editReply({ embeds: [quick.error(err.message)] });
  }
}

// ───────────────────────────── Staff side ─────────────────────────────

function answerFields(guild, response) {
  const set = response.meta?.set;
  if (!set) return response.answers.slice(0, 5).map((a) => ({ name: a.question.slice(0, 256), value: a.answer.slice(0, 1024) }));
  // Sets: show the role and the recruiter as mentions.
  return response.answers.slice(0, 5).map((a) => {
    let value = a.answer;
    if (a.answer === set.option_label && set.role_id) value = `<@&${set.role_id}> (${set.option_label})`;
    else if (set.recruiter_id && a.answer.endsWith(`(${set.recruiter_id})`)) value = `<@${set.recruiter_id}> (${set.recruiter_tag || set.recruiter_id})`;
    return { name: a.question.slice(0, 256), value: String(value).slice(0, 1024), inline: a.answer.length <= 40 };
  }).concat(set.nickname ? [{ name: t(guild.id, 'set.review.nickname'), value: `\`${set.nickname}\``, inline: true }] : []);
}

function reviewEmbed(guild, response, form, member) {
  const embed = new EmbedBuilder()
    .setColor(STATUS_COLOR[response.status])
    .setTitle(t(guild.id, response.meta?.set ? 'set.review.title' : 'form.review.title', { form: response.form_name, id: response.id }).slice(0, 256))
    .setDescription(`<@${response.user_id}> • \`${response.user_id}\``)
    .addFields(answerFields(guild, response))
    .addFields({ name: t(guild.id, 'form.review.status'), value: t(guild.id, `form.status.${response.status}`), inline: true })
    .addFields(response.meta?.absence ? [{ name: t(guild.id, 'absence.review.field'), value: t(guild.id, 'absence.review.value', absences.describe(guild.id, response.meta.absence)), inline: true }] : [])
    .setTimestamp(new Date(response.created_at));
  if (member?.user) embed.setThumbnail(member.user.displayAvatarURL());
  if (response.status === 'approved' || response.status === 'rejected') {
    embed.addFields({ name: t(guild.id, 'form.review.reviewer'), value: response.reviewer_id ? `<@${response.reviewer_id}>` : (response.reviewer_tag || '—'), inline: true });
    if (response.reason) embed.addFields({ name: t(guild.id, 'mod.field.reason'), value: response.reason.slice(0, 1024) });
  }
  if (form === null) embed.setFooter({ text: t(guild.id, 'form.review.deleted') });
  return embed;
}

function reviewButtons(guildId, response) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`fm:approve:${response.id}`).setLabel(t(guildId, 'form.button.approve')).setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`fm:reject:${response.id}`).setLabel(t(guildId, 'form.button.reject')).setEmoji('⛔').setStyle(ButtonStyle.Danger),
  );
}

async function submit(guild, member, form, answers, meta = {}) {
  const response = repo.create({
    form_id: form.id, form_name: form.name, guild_id: guild.id, user_id: member.id, user_tag: member.user.username, kind: form.kind,
    answers, meta, status: form.mode === 'approval' ? 'pending' : 'received',
  });
  bus.realtime(guild.id, 'form:new', { id: response.id, form: form.name, user: member.user.username });

  const channel = form.review_channel_id ? guild.channels.cache.get(form.review_channel_id) : null;
  if (channel?.isTextBased()) {
    const mention = form.mention_reviewers && form.reviewer_roles.length;
    try {
      // The answer is already saved: a failure here must not hide it from the member or the dashboard.
      const msg = await channel.send({
        content: mention ? form.reviewer_roles.map((r) => `<@&${r}>`).join(' ') : undefined,
        embeds: [reviewEmbed(guild, response, form, member)],
        components: response.status === 'pending' ? [reviewButtons(guild.id, response)] : [],
        allowedMentions: { roles: mention ? form.reviewer_roles : [] },
      });
      repo.setReviewMessage(response.id, channel.id, msg.id);
    } catch (err) {
      logger.warn(`Falha ao enviar a resposta #${response.id} do formulário #${form.id} para a equipe`, err.message);
    }
  } else {
    logger.warn(`Formulário #${form.id}: canal da equipe inválido; a resposta #${response.id} ficou só no painel.`);
  }

  await logs.log(guild, 'forms', {
    title: t(guild.id, 'form.log.submitted', { form: form.name, id: response.id }),
    actorId: member.id,
    summary: t(guild.id, 'form.log.submittedSummary', { user: member.user.username, form: form.name }),
    data: { formId: form.id, responseId: response.id },
  });

  // "Notify only" absence forms are registered right away; with approval, only once approved.
  if (meta.absence && response.status === 'received') {
    const { warning } = await absences.schedule(guild, absenceData(response, member.user.username));
    if (warning) return { ...response, absenceWarning: warning };
  }
  return response;
}

function absenceData(response, userTag) {
  const reasonAnswer = response.answers.find((a, i) => ![response.meta.absence.start_index, response.meta.absence.end_index].includes(i) && a.answer !== '—');
  return {
    user_id: response.user_id, user_tag: userTag || response.user_tag, form_id: response.form_id, form_name: response.form_name, response_id: response.id,
    role_id: response.meta.absence.role_id, starts_at: response.meta.absence.starts_at, ends_at: response.meta.absence.ends_at,
    return_message: response.meta.absence.return_message, reason: reasonAnswer?.answer ?? null,
  };
}

function canReview(member, form) {
  return hasAnyRole(member, form?.reviewer_roles || [], PermissionFlagsBits.ManageGuild);
}

async function updateReviewMessage(guild, response) {
  if (!response.review_channel_id || !response.review_message_id) return;
  const channel = guild.channels.cache.get(response.review_channel_id);
  const msg = await channel?.messages?.fetch(response.review_message_id).catch(() => null);
  if (!msg) return;
  const form = formRepo.find(guild.id, response.form_id) || null;
  const member = await guild.members.fetch(response.user_id).catch(() => null);
  await msg.edit({ embeds: [reviewEmbed(guild, response, form, member)], components: response.status === 'pending' ? [reviewButtons(guild.id, response)] : [] }).catch(() => null);
}

/** Loads a response for a staff button and checks permission. Replies and returns null on failure. */
async function loadForReview(interaction, id) {
  const response = repo.find(Number(id));
  if (!response || response.guild_id !== interaction.guildId) { await ephemeralError(interaction, 'form.error.notFound'); return null; }
  const form = formRepo.find(interaction.guildId, response.form_id);
  if (!canReview(interaction.member, form)) { await ephemeralError(interaction, 'form.error.noPermission'); return null; }
  if (response.status !== 'pending') {
    await interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'form.error.alreadyReviewed'))], flags: MessageFlags.Ephemeral });
    return null;
  }
  return response;
}

async function handleApprove(interaction, id) {
  const response = await loadForReview(interaction, id);
  if (!response) return;
  await interaction.deferUpdate();
  const { warnings } = await finalize(interaction.guild, response.id, 'approved', { id: interaction.user.id, tag: interaction.user.username }, null);
  if (warnings.length) await interaction.followUp({ embeds: [quick.warning(warnings.join('\n'))], flags: MessageFlags.Ephemeral });
}

async function handleRejectButton(interaction, id) {
  const response = await loadForReview(interaction, id);
  if (!response) return;
  const modal = new ModalBuilder().setCustomId(`fm:rejectform:${response.id}`).setTitle(t(interaction.guildId, 'form.rejectTitle')).addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel(t(interaction.guildId, 'mod.field.reason'))
      .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
  );
  await interaction.showModal(modal);
}

async function handleRejectSubmit(interaction, id) {
  const response = await loadForReview(interaction, id);
  if (!response) return;
  await interaction.deferUpdate();
  const reason = interaction.fields.getTextInputValue('reason')?.trim() || null;
  await finalize(interaction.guild, response.id, 'rejected', { id: interaction.user.id, tag: interaction.user.username }, reason);
}

/**
 * Approves or rejects a pending response. Used by the Discord buttons and the dashboard.
 * @returns {Promise<{ response: object, warnings: string[] }>}
 */
async function finalize(guild, id, status, reviewer, reason = null) {
  if (!repo.decide(id, { status, reviewerId: reviewer.id, reviewerTag: reviewer.tag, reason })) {
    throw new Error(t(guild.id, 'form.error.alreadyReviewed'));
  }
  const response = repo.find(id);
  const form = formRepo.find(guild.id, response.form_id);
  const warnings = [];
  const member = await guild.members.fetch(response.user_id).catch(() => null);

  let nickname = null;
  if (!member && status === 'approved') warnings.push('O membro não está mais no servidor: cargos e apelido não foram aplicados.');
  if (member && form && status === 'approved') {
    const set = response.meta?.set ? setSystem.approvalPlan(form, member, response.meta.set) : null;
    const add = [...new Set([...form.approved_roles, ...(set?.add || [])])].filter((r) => guild.roles.cache.has(r) && !member.roles.cache.has(r));
    const remove = [...new Set([...form.removed_roles, ...(set?.remove || [])])].filter((r) => member.roles.cache.has(r) && !add.includes(r));
    const why = `${set ? 'Set' : 'Formulário'} "${form.name}" #${response.id} aprovado`;
    if (set?.add.length && !guild.roles.cache.has(set.add[0])) warnings.push('O cargo escolhido no set não existe mais.');
    if (add.length) await member.roles.add(add, why).catch((e) => warnings.push(`Cargos: ${e.message}`));
    if (remove.length) await member.roles.remove(remove, why).catch((e) => warnings.push(`Remover cargos: ${e.message}`));
    if (set?.nickname) {
      const problem = setSystem.renameProblem(guild, member);
      if (problem) warnings.push(`Apelido não alterado: ${problem}. Coloque "${set.nickname}" manualmente.`);
      else {
        await member.setNickname(set.nickname, why).then(() => { nickname = set.nickname; })
          .catch((e) => warnings.push(`Apelido não alterado (${e.message}). Coloque "${set.nickname}" manualmente.`));
      }
    }
  }

  if (status === 'approved' && response.meta?.absence) {
    const { warning } = await absences.schedule(guild, absenceData(response, member?.user.username));
    if (warning) warnings.push(`Ausência: ${warning}`);
  }

  if (member && form?.dm_result) {
    const embed = new EmbedBuilder().setColor(STATUS_COLOR[status])
      .setTitle(t(guild.id, status === 'approved' ? 'form.dm.approved' : 'form.dm.rejected', { form: response.form_name, server: guild.name }).slice(0, 256))
      .setTimestamp(new Date());
    if (reason) embed.setDescription(`**${t(guild.id, 'mod.field.reason')}:** ${reason}`);
    if (status === 'approved' && response.meta?.set) {
      embed.setDescription(t(guild.id, nickname ? 'set.dm.approvedNick' : 'set.dm.approved', { role: response.meta.set.option_label, nick: nickname }));
    }
    await member.send({ embeds: [embed] }).catch(() => null);
  }

  await updateReviewMessage(guild, response);
  bus.realtime(guild.id, 'form:updated', { id: response.id, status });
  await logs.log(guild, 'forms', {
    title: t(guild.id, status === 'approved' ? 'form.log.approved' : 'form.log.rejected', { form: response.form_name, id: response.id }),
    actorId: reviewer.id,
    targetId: response.user_id,
    summary: `<@${response.user_id}> — ${t(guild.id, `form.status.${status}`)}`,
    fields: [
      { name: t(guild.id, 'form.review.reviewer'), value: mentionWithTag(reviewer), inline: true },
      ...(reason ? [{ name: t(guild.id, 'mod.field.reason'), value: reason }] : []),
      ...(nickname ? [{ name: t(guild.id, 'set.review.nickname'), value: nickname, inline: true }] : []),
      ...(warnings.length ? [{ name: '⚠️', value: warnings.join('\n').slice(0, 1024) }] : []),
    ],
    data: { formId: response.form_id, responseId: response.id, status },
  });
  return { response, warnings };
}

module.exports = {
  buildPanelMessage, publishPanel, deletePanelMessage, unmanageableRoles, setFieldCount: setSystem.setFieldCount,
  handleOpen, handleSubmit, handleApprove, handleRejectButton, handleRejectSubmit, finalize,
};
