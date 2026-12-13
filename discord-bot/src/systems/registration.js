'use strict';

const { mention, mentionWithTag, isUserId } = require('../utils/mention');

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const { questions: questionRepo, registrations: repo } = require('../database/repositories/registrations');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { buildMessage, quick, chunk } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { t } = require('../utils/i18n');
const { discordTs } = require('../utils/time');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('registration');

const partial = new Map(); // `${guildId}:${userId}` → { answers, expires }
const PARTIAL_TTL = 15 * 60_000;

const STATUS_COLOR = { pending: 0xf59e0b, approved: 0x22c55e, rejected: 0xef4444 };

// ───────────────────────────── Panel ─────────────────────────────

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'registration');
  if (!cfg.panelChannel) throw new Error('Defina o canal do painel de registro.');
  if (!questionRepo.list(guild.id).length) throw new Error('Cadastre pelo menos uma pergunta antes de publicar o painel.');
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal do painel inválido ou inacessível.');

  const button = new ButtonBuilder().setCustomId('rg:start').setLabel(cfg.buttonLabel).setStyle(ButtonStyle.Success);
  if (cfg.buttonEmoji) {
    try { button.setEmoji(cfg.buttonEmoji); } catch { /* ignore */ }
  }
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [new ActionRowBuilder().addComponents(button)] });

  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) {
      await existing.edit(payload);
      return existing;
    }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'registration', { panelMessageId: msg.id });
  return msg;
}

// ───────────────────────────── Form ─────────────────────────────

function pagesFor(guildId) {
  return chunk(questionRepo.list(guildId), 5);
}

function buildModal(guildId, page) {
  const pages = pagesFor(guildId);
  const list = pages[page] || [];
  const modal = new ModalBuilder().setCustomId(`rg:form:${page}`)
    .setTitle(pages.length > 1 ? `${t(guildId, 'reg.modalTitle')} (${page + 1}/${pages.length})` : t(guildId, 'reg.modalTitle'));
  list.forEach((q, i) => {
    const input = new TextInputBuilder().setCustomId(`q${i}`).setLabel(q.label.slice(0, 45))
      .setStyle(q.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(!!q.required).setMaxLength(Math.min(4000, q.max_length || 400));
    if (q.min_length) input.setMinLength(Math.min(q.min_length, q.max_length || 400));
    if (q.placeholder) input.setPlaceholder(q.placeholder.slice(0, 100));
    modal.addComponents(new ActionRowBuilder().addComponents(input));
  });
  return modal;
}

/** Returns an error translation key if the member cannot start a registration. */
function checkCanStart(member) {
  const guildId = member.guild.id;
  if (!settings.isEnabled(guildId, 'registration')) return 'reg.error.disabled';
  if (!questionRepo.list(guildId).length) return 'reg.error.noQuestions';
  const cfg = settings.get(guildId, 'registration');
  const last = repo.latestForUser(guildId, member.id);
  if (last?.status === 'pending') return 'reg.error.pending';
  if (last?.status === 'approved' && !cfg.allowReapply) return 'reg.error.alreadyApproved';
  if (last?.status === 'rejected' && cfg.reapplyCooldownMinutes) {
    const until = last.reviewed_at + cfg.reapplyCooldownMinutes * 60_000;
    if (Date.now() < until) return 'reg.error.cooldown';
  }
  return null;
}

async function handleStart(interaction) {
  const problem = checkCanStart(interaction.member);
  if (problem) {
    const last = repo.latestForUser(interaction.guildId, interaction.user.id);
    const until = last?.reviewed_at ? last.reviewed_at + settings.get(interaction.guildId, 'registration').reapplyCooldownMinutes * 60_000 : Date.now();
    return interaction.reply({ embeds: [quick.error(t(interaction.guildId, problem, { time: discordTs(until, 'R') }))], flags: MessageFlags.Ephemeral });
  }
  partial.delete(`${interaction.guildId}:${interaction.user.id}`);
  return interaction.showModal(buildModal(interaction.guildId, 0));
}

async function handleNext(interaction, page) {
  const key = `${interaction.guildId}:${interaction.user.id}`;
  const state = partial.get(key);
  if (!state || state.expires < Date.now()) {
    partial.delete(key);
    return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'reg.error.expired'))], flags: MessageFlags.Ephemeral });
  }
  return interaction.showModal(buildModal(interaction.guildId, Number(page)));
}

async function handleFormSubmit(interaction, pageRaw) {
  const page = Number(pageRaw);
  const guildId = interaction.guildId;
  const key = `${guildId}:${interaction.user.id}`;
  const pages = pagesFor(guildId);
  const list = pages[page] || [];
  const state = page === 0 ? { answers: [] } : partial.get(key);
  if (!state) return interaction.reply({ embeds: [quick.error(t(guildId, 'reg.error.expired'))], flags: MessageFlags.Ephemeral });

  list.forEach((q, i) => {
    state.answers.push({ question: q.label, answer: interaction.fields.getTextInputValue(`q${i}`)?.trim() || '—' });
  });

  if (page + 1 < pages.length) {
    partial.set(key, { answers: state.answers, expires: Date.now() + PARTIAL_TTL });
    const btn = new ButtonBuilder().setCustomId(`rg:next:${page + 1}`).setStyle(ButtonStyle.Primary)
      .setLabel(t(guildId, 'reg.continue', { page: page + 2, total: pages.length }));
    return interaction.reply({ embeds: [quick.info(t(guildId, 'reg.partSaved'))], components: [new ActionRowBuilder().addComponents(btn)], flags: MessageFlags.Ephemeral });
  }

  partial.delete(key);
  // Pages after the first are opened from our own ephemeral "continue" message: update it in place.
  const fromStep = page > 0 && interaction.isFromMessage();
  if (fromStep) await interaction.deferUpdate();
  else await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const problem = checkCanStart(interaction.member);
  const respond = (payload) => interaction.editReply(fromStep ? { ...payload, components: [] } : payload);
  if (problem) return respond({ embeds: [quick.error(t(guildId, problem, { time: '' }))] });

  try {
    const result = await submit(interaction.guild, interaction.member, state.answers);
    return respond({ embeds: [quick.success(t(guildId, result.status === 'approved' ? 'reg.submittedApproved' : 'reg.submitted'))] });
  } catch (err) {
    logger.error('Erro ao enviar registro', err);
    return respond({ embeds: [quick.error(err.message)] });
  }
}

// ───────────────────────────── Review ─────────────────────────────

function reviewEmbed(guild, reg, member) {
  const cfg = settings.get(guild.id, 'registration');
  const embed = new EmbedBuilder()
    .setColor(STATUS_COLOR[reg.status])
    .setTitle(t(guild.id, 'reg.review.title', { id: reg.id }))
    .setDescription(`<@${reg.user_id}> • \`${reg.user_id}\``)
    .addFields(reg.answers.slice(0, 20).map((a) => ({ name: a.question.slice(0, 256), value: a.answer.slice(0, 1024) })))
    .addFields(
      { name: t(guild.id, 'reg.review.status'), value: t(guild.id, `reg.status.${reg.status}`), inline: true },
      { name: t(guild.id, 'reg.review.created'), value: discordTs(reg.created_at, 'R'), inline: true },
    )
    .setTimestamp(new Date(reg.created_at));
  if (member?.user) {
    embed.setThumbnail(member.user.displayAvatarURL());
    embed.addFields({ name: t(guild.id, 'reg.review.account'), value: discordTs(member.user.createdTimestamp, 'R'), inline: true });
  }
  if (reg.status === 'pending' && cfg.requiredApprovals > 1) {
    embed.addFields({
      name: t(guild.id, 'reg.review.approvals'),
      value: `${reg.approvals.length}/${cfg.requiredApprovals}${reg.approvals.length ? ` — ${reg.approvals.map((id) => `<@${id}>`).join(', ')}` : ''}`,
    });
  }
  if (reg.status !== 'pending') {
    embed.addFields({ name: t(guild.id, 'reg.review.reviewer'), value: reg.reviewer_id ? `<@${reg.reviewer_id}>` : (reg.reviewer_tag || 'Sistema'), inline: true });
    if (reg.reason) embed.addFields({ name: t(guild.id, 'mod.field.reason'), value: reg.reason });
  }
  return embed;
}

function reviewButtons(guildId, reg) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`rg:approve:${reg.id}`).setLabel(t(guildId, 'reg.button.approve')).setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`rg:reject:${reg.id}`).setLabel(t(guildId, 'reg.button.reject')).setEmoji('⛔').setStyle(ButtonStyle.Danger),
  );
}

async function submit(guild, member, answers) {
  const cfg = settings.get(guild.id, 'registration');
  const reg = repo.create({ guild_id: guild.id, user_id: member.id, user_tag: member.user.username, answers });
  stats.increment(guild.id, 'registrations');
  bus.realtime(guild.id, 'registration:new', { id: reg.id, user: member.user.username });
  await logs.log(guild, 'registration', {
    title: t(guild.id, 'reg.log.submitted', { id: reg.id }),
    actorId: member.id,
    summary: t(guild.id, 'reg.log.submittedSummary', { user: member.user.username }),
    data: { registrationId: reg.id },
  });

  if (!cfg.requireApproval) {
    await finalize(guild, reg.id, 'approved', { id: guild.members.me.id, tag: 'Automático' }, null);
    return repo.find(reg.id);
  }

  const channel = cfg.reviewChannel ? guild.channels.cache.get(cfg.reviewChannel) : null;
  if (channel?.isTextBased()) {
    const msg = await channel.send({
      content: cfg.reviewerRoles.length ? cfg.reviewerRoles.map((r) => `<@&${r}>`).join(' ') : undefined,
      embeds: [reviewEmbed(guild, reg, member)],
      components: [reviewButtons(guild.id, reg)],
      allowedMentions: { roles: cfg.reviewerRoles },
    }).catch((err) => {
      logger.warn('Falha ao enviar registro para revisão', err.message);
      return null;
    });
    if (msg) repo.setReviewMessage(reg.id, channel.id, msg.id);
  }
  return reg;
}

function canReview(member) {
  const cfg = settings.get(member.guild.id, 'registration');
  return hasAnyRole(member, cfg.reviewerRoles, PermissionFlagsBits.ManageRoles);
}

async function updateReviewMessage(guild, reg) {
  if (!reg.review_channel_id || !reg.review_message_id) return;
  const channel = guild.channels.cache.get(reg.review_channel_id);
  const msg = await channel?.messages?.fetch(reg.review_message_id).catch(() => null);
  if (!msg) return;
  const member = await guild.members.fetch(reg.user_id).catch(() => null);
  await msg.edit({ embeds: [reviewEmbed(guild, reg, member)], components: reg.status === 'pending' ? [reviewButtons(guild.id, reg)] : [] }).catch(() => null);
}

async function handleApprove(interaction, id) {
  if (!canReview(interaction.member)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'reg.error.noPermission'))], flags: MessageFlags.Ephemeral });
  const reg = repo.find(Number(id));
  if (!reg || reg.guild_id !== interaction.guildId) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'reg.error.notFound'))], flags: MessageFlags.Ephemeral });
  if (reg.status !== 'pending') return interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'reg.error.alreadyReviewed'))], flags: MessageFlags.Ephemeral });
  if (reg.approvals.includes(interaction.user.id)) return interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'reg.error.alreadyVoted'))], flags: MessageFlags.Ephemeral });

  await interaction.deferUpdate();
  const cfg = settings.get(interaction.guildId, 'registration');
  const approvals = [...reg.approvals, interaction.user.id];
  repo.setApprovals(reg.id, approvals);
  if (approvals.length >= cfg.requiredApprovals) {
    await finalize(interaction.guild, reg.id, 'approved', { id: interaction.user.id, tag: interaction.user.username }, null);
  } else {
    await updateReviewMessage(interaction.guild, repo.find(reg.id));
    await interaction.followUp({ embeds: [quick.info(t(interaction.guildId, 'reg.voteCounted', { count: approvals.length, required: cfg.requiredApprovals }))], flags: MessageFlags.Ephemeral });
  }
}

async function handleRejectButton(interaction, id) {
  if (!canReview(interaction.member)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'reg.error.noPermission'))], flags: MessageFlags.Ephemeral });
  const modal = new ModalBuilder().setCustomId(`rg:rejectform:${id}`).setTitle(t(interaction.guildId, 'reg.rejectTitle')).addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel(t(interaction.guildId, 'mod.field.reason'))
      .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
  );
  return interaction.showModal(modal);
}

async function handleRejectSubmit(interaction, id) {
  if (!canReview(interaction.member)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'reg.error.noPermission'))], flags: MessageFlags.Ephemeral });
  const reg = repo.find(Number(id));
  if (!reg || reg.guild_id !== interaction.guildId || reg.status !== 'pending') {
    return interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'reg.error.alreadyReviewed'))], flags: MessageFlags.Ephemeral });
  }
  await interaction.deferUpdate();
  const reason = interaction.fields.getTextInputValue('reason')?.trim() || null;
  await finalize(interaction.guild, reg.id, 'rejected', { id: interaction.user.id, tag: interaction.user.username }, reason);
}

function formatNickname(format, member, answers) {
  let nick = format.replace(/\{user\.name\}/g, member.displayName).replace(/\{user\.username\}/g, member.user.username);
  answers.forEach((a, i) => { nick = nick.replace(new RegExp(`\\{q${i + 1}\\}`, 'g'), a.answer); });
  return nick.slice(0, 32);
}

/**
 * Approves or rejects a registration. Used by Discord buttons and the dashboard.
 * @returns {Promise<{ registration: object, warnings: string[] }>}
 */
async function finalize(guild, id, status, reviewer, reason = null) {
  const cfg = settings.get(guild.id, 'registration');
  const changed = repo.decide(id, { status, reviewerId: reviewer.id, reviewerTag: reviewer.tag, reason });
  if (!changed) throw new Error(t(guild.id, 'reg.error.alreadyReviewed'));
  const reg = repo.find(id);
  const warnings = [];
  const member = await guild.members.fetch(reg.user_id).catch(() => null);

  if (member && status === 'approved') {
    const add = cfg.approvedRoles.filter((r) => guild.roles.cache.has(r));
    const remove = [...cfg.removeRolesOnApprove, ...cfg.visitorRoles].filter((r) => member.roles.cache.has(r));
    if (add.length) await member.roles.add(add, `Registro #${reg.id} aprovado`).catch((e) => warnings.push(`Cargos: ${e.message}`));
    if (remove.length) await member.roles.remove(remove, `Registro #${reg.id} aprovado`).catch((e) => warnings.push(`Remover cargos: ${e.message}`));
    if (cfg.nicknameFormat) {
      await member.setNickname(formatNickname(cfg.nicknameFormat, member, reg.answers), `Registro #${reg.id}`).catch((e) => warnings.push(`Apelido: ${e.message}`));
    }
  }

  if (member && cfg.dmResult) {
    const embed = new EmbedBuilder().setColor(STATUS_COLOR[status])
      .setTitle(t(guild.id, status === 'approved' ? 'reg.dm.approved' : 'reg.dm.rejected', { server: guild.name }))
      .setTimestamp(new Date());
    if (reason) embed.setDescription(`**${t(guild.id, 'mod.field.reason')}:** ${reason}`);
    await member.send({ embeds: [embed] }).catch(() => null);
  }

  if (member && status === 'rejected' && cfg.rejectAction === 'kick' && member.kickable) {
    await member.kick(`Registro #${reg.id} reprovado: ${reason || '-'}`).catch((e) => warnings.push(`Expulsão: ${e.message}`));
  }

  await updateReviewMessage(guild, reg);
  bus.realtime(guild.id, 'registration:updated', { id: reg.id, status });
  await logs.log(guild, 'registration', {
    title: t(guild.id, status === 'approved' ? 'reg.log.approved' : 'reg.log.rejected', { id: reg.id }),
    actorId: reviewer.id,
    targetId: reg.user_id,
    summary: `<@${reg.user_id}> — ${t(guild.id, `reg.status.${status}`)}`,
    fields: [
      { name: t(guild.id, 'reg.review.reviewer'), value: mentionWithTag(reviewer), inline: true },
      { name: t(guild.id, 'mod.field.user'), value: `<@${reg.user_id}>`, inline: true },
      ...(reason ? [{ name: t(guild.id, 'mod.field.reason'), value: reason }] : []),
      ...(warnings.length ? [{ name: '⚠️', value: warnings.join('\n').slice(0, 1024) }] : []),
    ],
    data: { registrationId: reg.id, status },
  });
  return { registration: reg, warnings };
}

/** Gives visitor roles when someone joins (if registration is enabled). */
async function onMemberJoin(member) {
  if (member.user.bot || !settings.isEnabled(member.guild.id, 'registration')) return;
  const roles = settings.get(member.guild.id, 'registration').visitorRoles.filter((r) => member.guild.roles.cache.has(r));
  if (roles.length) await member.roles.add(roles, 'Cargo de visitante (registro)').catch((err) => logger.warn('Falha ao dar cargo de visitante', err.message));
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of partial) if (v.expires < now) partial.delete(k);
}, 60_000).unref();

module.exports = {
  publishPanel, handleStart, handleNext, handleFormSubmit, handleApprove, handleRejectButton, handleRejectSubmit,
  finalize, onMemberJoin, canReview,
};
