'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder, MessageFlags,
  PermissionFlagsBits, StringSelectMenuBuilder,
} = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { responses: repo, actions } = require('../database/repositories/whitelist');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { hasAnyRole } = require('../utils/permissions');
const { mentionWithTag } = require('../utils/mention');
const logger = require('../utils/logger')('whitelist');

/**
 * Whitelist com perguntas, respondida passo a passo numa mensagem que só a pessoa vê.
 * Perguntas de escolha podem ter resposta certa: a nota (em %) decide sozinha nos modos "auto" e "hybrid".
 */

const STATUS_COLOR = { pending: 0xf59e0b, approved: 0x22c55e, rejected: 0xef4444 };
const STATUS_LABEL = { pending: 'Aguardando a equipe', approved: 'Aprovada', rejected: 'Reprovada' };
const sessions = new Map(); // `${guildId}:${userId}` -> { steps, answers, gameId, expires }
const ephemeral = (embed, components = []) => ({ embeds: [embed], components, flags: MessageFlags.Ephemeral });

// ───────────────────────────── Painel ─────────────────────────────

function problems(guild, cfg = settings.get(guild.id, 'whitelist')) {
  const out = [];
  if (!cfg.questions.length && !cfg.askGameId) out.push('Adicione pelo menos uma pergunta.');
  if (cfg.mode !== 'auto' && !cfg.reviewChannel) out.push('Escolha o canal da equipe, onde os pedidos chegam.');
  if ((cfg.mode === 'auto' || cfg.mode === 'hybrid') && !cfg.questions.some((q) => q.type === 'choice' && q.correct !== null)) {
    out.push('Para aprovar ou reprovar sozinho, marque a resposta certa em pelo menos uma pergunta de escolha.');
  }
  if (!cfg.approvedRoles.length) out.push('Escolha o cargo que a pessoa ganha quando é aprovada.');
  const me = guild.members.me;
  const bad = [...cfg.approvedRoles, ...cfg.removedRoles].filter((id) => {
    const role = guild.roles.cache.get(id);
    return role && (role.managed || !me || me.roles.highest.comparePositionTo(role) <= 0);
  });
  if (bad.length) out.push(`O bot não consegue dar ou tirar estes cargos (estão acima do cargo do bot): ${bad.map((id) => guild.roles.cache.get(id)?.name || id).join(', ')}.`);
  if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) out.push('O bot precisa da permissão "Gerenciar cargos".');
  return out;
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'whitelist');
  if (!cfg.panelChannel) throw new Error('Escolha o canal onde a mensagem da whitelist vai ficar.');
  const list = problems(guild, cfg);
  if (list.length) throw new Error(list.join(' '));
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal da whitelist inválido ou inacessível.');
  const btn = new ButtonBuilder().setCustomId('wl:start').setLabel(cfg.buttonLabel).setStyle(ButtonStyle.Success);
  if (cfg.buttonEmoji) { try { btn.setEmoji(cfg.buttonEmoji); } catch { /* emoji inválido */ } }
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [new ActionRowBuilder().addComponents(btn)] });
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'whitelist', { panelMessageId: msg.id });
  return msg;
}

// ───────────────────────────── Responder ─────────────────────────────

function buildSteps(cfg) {
  const steps = [];
  if (cfg.askGameId) steps.push({ type: 'text', text: cfg.gameIdLabel, gameId: true, paragraph: false, minLength: 1 });
  for (const q of cfg.questions) steps.push({ ...q });
  return steps;
}

/** Por que a pessoa não pode fazer a whitelist agora, ou null. */
function blockReason(guild, member, cfg) {
  const last = repo.latestForUser(guild.id, member.id);
  if (last?.status === 'pending') return 'Você já enviou uma whitelist. Aguarde a equipe responder.';
  if (last?.status === 'approved' && cfg.approvedRoles.some((r) => member.roles.cache.has(r))) return 'Você já foi aprovado(a) na whitelist!';
  if (cfg.maxAttempts && repo.attempts(guild.id, member.id) >= cfg.maxAttempts) return `Você já usou as ${cfg.maxAttempts} tentativas permitidas. Fale com a equipe.`;
  if (last?.status === 'rejected' && cfg.cooldownHours) {
    const until = (last.decided_at || last.created_at) + cfg.cooldownHours * 3600_000;
    if (until > Date.now()) return `Sua última whitelist foi reprovada. Você pode tentar de novo <t:${Math.ceil(until / 1000)}:R>.`;
  }
  return null;
}

function stepView(guild, session, warning = null) {
  const i = session.answers.length;
  const step = session.steps[i];
  const total = session.steps.length;
  const embed = new EmbedBuilder().setColor(0x22c55e)
    .setTitle(`Whitelist • Pergunta ${i + 1} de ${total}`)
    .setDescription(`**${step.text}**${step.type === 'choice' ? '\n\nEscolha uma opção na lista abaixo.' : '\n\nClique em **Responder** para escrever a resposta.'}${warning ? `\n\n⚠️ ${warning}` : ''}`)
    .setFooter({ text: 'Só você vê esta mensagem. Não feche o Discord até terminar.' })
    .addFields({ name: 'Tempo', value: `Termina <t:${Math.ceil(session.expires / 1000)}:R>`, inline: true });
  const rows = [];
  if (step.type === 'choice') {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`wl:pick:${i}`).setPlaceholder('Escolha sua resposta')
      .addOptions(step.options.map((o, idx) => ({ label: o.slice(0, 100), value: String(idx) })))));
    rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('wl:cancel').setLabel('Cancelar').setStyle(ButtonStyle.Secondary)));
  } else {
    rows.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`wl:ask:${i}`).setLabel('Responder').setEmoji('✏️').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('wl:cancel').setLabel('Cancelar').setStyle(ButtonStyle.Secondary),
    ));
  }
  return { embeds: [embed], components: rows };
}

function sessionOf(interaction) {
  const key = `${interaction.guildId}:${interaction.user.id}`;
  const s = sessions.get(key);
  if (!s) return null;
  if (s.expires < Date.now()) { sessions.delete(key); return null; }
  return s;
}

const expired = (interaction) => interaction.update({ embeds: [quick.error('O tempo acabou ou a whitelist foi reiniciada. Clique no botão da whitelist de novo.')], components: [] });

async function handleStart(interaction) {
  const { guild, member } = interaction;
  if (!settings.isEnabled(guild.id, 'whitelist')) return interaction.reply(ephemeral(quick.error('A whitelist está fechada no momento.')));
  const cfg = settings.get(guild.id, 'whitelist');
  const steps = buildSteps(cfg);
  if (!steps.length) return interaction.reply(ephemeral(quick.error('A whitelist ainda não foi configurada.')));
  const reason = blockReason(guild, member, cfg);
  if (reason) return interaction.reply(ephemeral(quick.warning(reason)));
  const session = { steps, answers: [], gameId: null, expires: Date.now() + cfg.timeLimitMinutes * 60_000 };
  sessions.set(`${guild.id}:${member.id}`, session);
  return interaction.reply({ ...stepView(guild, session), flags: MessageFlags.Ephemeral });
}

async function handleCancel(interaction) {
  sessions.delete(`${interaction.guildId}:${interaction.user.id}`);
  return interaction.update({ embeds: [quick.info('Whitelist cancelada. Você pode começar de novo quando quiser.')], components: [] });
}

async function handlePick(interaction, stepIndex) {
  const s = sessionOf(interaction);
  if (!s) return expired(interaction);
  if (Number(stepIndex) !== s.answers.length) return interaction.update(stepView(interaction.guild, s));
  const step = s.steps[s.answers.length];
  const choice = Number(interaction.values[0]);
  s.answers.push({ question: step.text, answer: step.options[choice] ?? '—', correct: step.correct === null || step.correct === undefined ? null : choice === step.correct });
  return next(interaction, s);
}

async function handleAsk(interaction, stepIndex) {
  const s = sessionOf(interaction);
  if (!s) return expired(interaction);
  if (Number(stepIndex) !== s.answers.length) return interaction.update(stepView(interaction.guild, s));
  const step = s.steps[s.answers.length];
  const input = new TextInputBuilder().setCustomId('answer').setLabel(step.text.length > 45 ? 'Sua resposta' : step.text)
    .setStyle(step.paragraph ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(true)
    .setMaxLength(step.gameId ? 20 : step.paragraph ? 1000 : 300);
  if (step.minLength) input.setMinLength(Math.min(step.minLength, step.paragraph ? 1000 : 300));
  if (step.text.length > 45) input.setPlaceholder(step.text.slice(0, 100));
  const modal = new ModalBuilder().setCustomId(`wl:text:${stepIndex}`).setTitle(`Whitelist • Pergunta ${s.answers.length + 1}`).addComponents(new ActionRowBuilder().addComponents(input));
  return interaction.showModal(modal);
}

async function handleText(interaction, stepIndex) {
  const s = sessionOf(interaction);
  if (!s) return expired(interaction);
  if (Number(stepIndex) !== s.answers.length) return interaction.update(stepView(interaction.guild, s));
  const step = s.steps[s.answers.length];
  const value = interaction.fields.getTextInputValue('answer').replace(/\s+/g, ' ').trim();
  if (step.gameId) {
    const cfg = settings.get(interaction.guildId, 'whitelist');
    if (cfg.gameIdNumeric && !/^\d{1,10}$/.test(value)) return interaction.update(stepView(interaction.guild, s, 'O ID precisa ter só números. Tente de novo.'));
    const taken = repo.gameIdTaken(interaction.guildId, value, interaction.user.id);
    if (taken) return interaction.update(stepView(interaction.guild, s, 'Este ID já está ligado a outra pessoa aprovada. Confira o número ou fale com a equipe.'));
    s.gameId = value;
  }
  if (step.minLength && value.length < step.minLength) return interaction.update(stepView(interaction.guild, s, `Escreva pelo menos ${step.minLength} caracteres.`));
  s.answers.push({ question: step.text, answer: value, correct: null, gameId: step.gameId || undefined });
  return next(interaction, s);
}

async function next(interaction, s) {
  if (s.answers.length < s.steps.length) return interaction.update(stepView(interaction.guild, s));
  sessions.delete(`${interaction.guildId}:${interaction.user.id}`);
  await interaction.deferUpdate();
  const { response, warnings } = await submit(interaction.guild, interaction.member, s);
  const embed = new EmbedBuilder().setColor(STATUS_COLOR[response.status]);
  if (response.status === 'pending') embed.setTitle('Whitelist enviada!').setDescription('A equipe vai analisar suas respostas. Você recebe o resultado no privado (deixe as mensagens diretas abertas).');
  else if (response.status === 'approved') embed.setTitle('Whitelist aprovada! 🎉').setDescription(`Você acertou ${response.score}% das perguntas. Bem-vindo(a) à cidade!`);
  else embed.setTitle('Whitelist reprovada').setDescription(`Você acertou ${response.score}% das perguntas e o mínimo é ${settings.get(interaction.guildId, 'whitelist').minScore}%.${settings.get(interaction.guildId, 'whitelist').cooldownHours ? ' Estude as regras e tente de novo mais tarde.' : ''}`);
  if (warnings.length) logger.warn(`Whitelist #${response.id}: ${warnings.join(' | ')}`);
  return interaction.editReply({ embeds: [embed], components: [] });
}

function scoreOf(answers) {
  const graded = answers.filter((a) => a.correct !== null && a.correct !== undefined);
  if (!graded.length) return null;
  return Math.round((graded.filter((a) => a.correct).length / graded.length) * 100);
}

/** Salva as respostas, decide sozinho quando o modo manda e avisa a equipe. */
async function submit(guild, member, session) {
  const cfg = settings.get(guild.id, 'whitelist');
  const score = scoreOf(session.answers);
  let decision = null;
  if (score !== null && cfg.mode === 'auto') decision = score >= cfg.minScore ? 'approved' : 'rejected';
  if (score !== null && cfg.mode === 'hybrid' && score < cfg.minScore) decision = 'rejected';
  const response = repo.create({ guild_id: guild.id, user_id: member.id, user_tag: member.user.username, game_id: session.gameId, answers: session.answers, score, status: 'pending' });
  bus.realtime(guild.id, 'whitelist:new', { id: response.id, user: member.user.username });

  const channel = cfg.reviewChannel ? guild.channels.cache.get(cfg.reviewChannel) : null;
  if (channel?.isTextBased()) {
    const mention = !decision && cfg.mentionReviewers && cfg.reviewerRoles.length;
    try {
      const msg = await channel.send({
        content: mention ? cfg.reviewerRoles.map((r) => `<@&${r}>`).join(' ') : undefined,
        embeds: [reviewEmbed(guild, response, member)],
        components: decision ? [] : [reviewButtons(response)],
        allowedMentions: { roles: mention ? cfg.reviewerRoles : [] },
      });
      repo.setReviewMessage(response.id, channel.id, msg.id);
    } catch (err) {
      logger.warn(`Não consegui mandar a whitelist #${response.id} para a equipe: ${err.message}`);
    }
  }
  await logs.log(guild, 'whitelist', {
    title: `Whitelist #${response.id} enviada`, actorId: member.id,
    summary: `${member.user.username} respondeu a whitelist${score !== null ? ` (nota ${score}%)` : ''}.`, data: { responseId: response.id },
  }).catch(() => null);
  if (!decision) return { response: repo.find(response.id), warnings: [] };
  const auto = { id: null, tag: 'Correção automática' };
  const reason = decision === 'rejected' ? `Nota ${score}% (mínimo ${cfg.minScore}%)` : null;
  return finalize(guild, response.id, decision, auto, reason);
}

// ───────────────────────────── Equipe ─────────────────────────────

function reviewEmbed(guild, response, member) {
  const lines = [];
  let size = 0;
  for (const a of response.answers) {
    const mark = a.correct === true ? ' ✅' : a.correct === false ? ' ❌' : '';
    const line = `**${a.question.slice(0, 200)}**\n> ${String(a.answer).slice(0, 300).replace(/\n/g, '\n> ')}${mark}`;
    if (size + line.length > 3600) { lines.push('*… mais respostas no painel.*'); break; }
    lines.push(line); size += line.length + 2;
  }
  const embed = new EmbedBuilder().setColor(STATUS_COLOR[response.status])
    .setTitle(`Whitelist #${response.id}`)
    .setDescription(`<@${response.user_id}> • \`${response.user_id}\`\n\n${lines.join('\n\n')}`.slice(0, 4096))
    .addFields({ name: 'Situação', value: STATUS_LABEL[response.status], inline: true })
    .setTimestamp(new Date(response.created_at));
  if (response.game_id) embed.addFields({ name: 'ID na cidade', value: `\`${response.game_id}\``, inline: true });
  if (response.score !== null && response.score !== undefined) embed.addFields({ name: 'Nota', value: `${response.score}%`, inline: true });
  if (response.status !== 'pending') {
    embed.addFields({ name: 'Avaliado por', value: response.reviewer_id ? `<@${response.reviewer_id}>` : (response.reviewer_tag || '—'), inline: true });
    if (response.reason) embed.addFields({ name: 'Motivo', value: response.reason.slice(0, 1024) });
  }
  if (member?.user) embed.setThumbnail(member.user.displayAvatarURL());
  return embed;
}

function reviewButtons(response) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`wl:approve:${response.id}`).setLabel('Aprovar').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`wl:reject:${response.id}`).setLabel('Reprovar').setEmoji('⛔').setStyle(ButtonStyle.Danger),
  );
}

async function loadForReview(interaction, id) {
  const response = repo.find(Number(id));
  if (!response || response.guild_id !== interaction.guildId) { await interaction.reply(ephemeral(quick.error('Whitelist não encontrada.'))); return null; }
  const cfg = settings.get(interaction.guildId, 'whitelist');
  if (!hasAnyRole(interaction.member, cfg.reviewerRoles, PermissionFlagsBits.ManageGuild)) { await interaction.reply(ephemeral(quick.error('Você não pode avaliar whitelists.'))); return null; }
  if (response.status !== 'pending') { await interaction.reply(ephemeral(quick.warning('Esta whitelist já foi avaliada.'))); return null; }
  return response;
}

async function handleApprove(interaction, id) {
  const response = await loadForReview(interaction, id);
  if (!response) return;
  await interaction.deferUpdate();
  const { warnings } = await finalize(interaction.guild, response.id, 'approved', { id: interaction.user.id, tag: interaction.user.username });
  if (warnings.length) await interaction.followUp(ephemeral(quick.warning(warnings.join('\n')))).catch(() => null);
}

async function handleRejectButton(interaction, id) {
  const response = await loadForReview(interaction, id);
  if (!response) return;
  return interaction.showModal(new ModalBuilder().setCustomId(`wl:rejectform:${response.id}`).setTitle('Reprovar whitelist').addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel('Motivo (a pessoa recebe no privado)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
  ));
}

async function handleRejectSubmit(interaction, id) {
  const response = await loadForReview(interaction, id);
  if (!response) return;
  await interaction.deferUpdate();
  const reason = interaction.fields.getTextInputValue('reason')?.trim() || null;
  await finalize(interaction.guild, response.id, 'rejected', { id: interaction.user.id, tag: interaction.user.username }, reason);
}

/**
 * Aprova ou reprova. Usado pelos botões, pelo painel e pela correção automática.
 * @returns {Promise<{ response: object, warnings: string[] }>}
 */
async function finalize(guild, id, status, reviewer, reason = null) {
  if (!repo.decide(id, { status, reviewerId: reviewer.id, reviewerTag: reviewer.tag, reason })) throw new Error('Esta whitelist já foi avaliada.');
  const response = repo.find(id);
  const cfg = settings.get(guild.id, 'whitelist');
  const warnings = [];
  const member = await guild.members.fetch(response.user_id).catch(() => null);
  if (status === 'approved') {
    if (!member) warnings.push('A pessoa não está mais no servidor: os cargos não foram dados.');
    else {
      const add = cfg.approvedRoles.filter((r) => guild.roles.cache.has(r) && !member.roles.cache.has(r));
      const remove = cfg.removedRoles.filter((r) => member.roles.cache.has(r) && !add.includes(r));
      const why = `Whitelist #${response.id} aprovada`;
      if (add.length) await member.roles.add(add, why).catch((e) => warnings.push(`Cargos: ${e.message}`));
      if (remove.length) await member.roles.remove(remove, why).catch((e) => warnings.push(`Remover cargos: ${e.message}`));
    }
    const fivem = settings.get(guild.id, 'fivem');
    if (response.game_id && settings.isEnabled(guild.id, 'fivem') && fivem.whitelistSync) {
      actions.push(guild.id, 'whitelist', { game_id: response.game_id, discord_id: response.user_id, approved: true });
    }
  }
  if (member && cfg.dmResult) {
    const embed = new EmbedBuilder().setColor(STATUS_COLOR[status]).setTimestamp(new Date())
      .setTitle(status === 'approved' ? `Sua whitelist em ${guild.name} foi aprovada! 🎉` : `Sua whitelist em ${guild.name} foi reprovada`.slice(0, 256));
    if (status === 'approved' && response.game_id) embed.setDescription(`Seu ID **${response.game_id}** já pode entrar na cidade.`);
    if (reason) embed.setDescription(`**Motivo:** ${reason}`);
    await member.send({ embeds: [embed] }).catch(() => null);
  }
  if (response.review_channel_id && response.review_message_id) {
    const ch = guild.channels.cache.get(response.review_channel_id);
    const msg = await ch?.messages?.fetch(response.review_message_id).catch(() => null);
    if (msg) await msg.edit({ embeds: [reviewEmbed(guild, response, member)], components: [] }).catch(() => null);
  }
  bus.realtime(guild.id, 'whitelist:updated', { id: response.id, status });
  await logs.log(guild, 'whitelist', {
    title: `Whitelist #${response.id} ${status === 'approved' ? 'aprovada' : 'reprovada'}`,
    actorId: reviewer.id, targetId: response.user_id,
    summary: `<@${response.user_id}> — ${STATUS_LABEL[status]}`,
    fields: [
      { name: 'Avaliado por', value: reviewer.id ? mentionWithTag(reviewer) : reviewer.tag, inline: true },
      ...(response.score !== null ? [{ name: 'Nota', value: `${response.score}%`, inline: true }] : []),
      ...(reason ? [{ name: 'Motivo', value: reason }] : []),
      ...(warnings.length ? [{ name: '⚠️', value: warnings.join('\n').slice(0, 1024) }] : []),
    ],
    data: { responseId: response.id, status },
  }).catch(() => null);
  return { response: repo.find(id), warnings };
}

module.exports = {
  problems, publishPanel, handleStart, handleCancel, handlePick, handleAsk, handleText,
  handleApprove, handleRejectButton, handleRejectSubmit, finalize, scoreOf, _sessions: sessions,
};
