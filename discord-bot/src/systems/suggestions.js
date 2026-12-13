'use strict';

const { mention, mentionWithTag, isUserId } = require('../utils/mention');

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const repo = require('../database/repositories/suggestions');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { t } = require('../utils/i18n');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('suggestions');

const STATUS_COLOR = { pending: 0x22c55e, approved: 0x22c55e, rejected: 0xef4444 };

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'suggestions');
  if (!cfg.panelChannel) throw new Error('Defina o canal do painel de sugestões.');
  if (!cfg.channel) throw new Error('Defina o canal onde as sugestões serão publicadas.');
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal do painel inválido ou inacessível.');

  const row = new ActionRowBuilder();
  const btn = new ButtonBuilder().setCustomId('sg:new').setLabel(cfg.buttonLabel).setStyle(ButtonStyle.Primary);
  if (cfg.buttonEmoji) {
    try { btn.setEmoji(cfg.buttonEmoji); } catch { /* ignore */ }
  }
  row.addComponents(btn);
  if (cfg.allowAnonymous) {
    row.addComponents(new ButtonBuilder().setCustomId('sg:new:anon').setLabel(t(guild.id, 'sug.button.anonymous')).setEmoji('🕶️').setStyle(ButtonStyle.Secondary));
  }
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [row] });
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) {
      await existing.edit(payload);
      return existing;
    }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'suggestions', { panelMessageId: msg.id });
  return msg;
}

function modal(guildId, anonymous) {
  return new ModalBuilder().setCustomId(anonymous ? 'sg:form:anon' : 'sg:form').setTitle(t(guildId, 'sug.modalTitle')).addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('title').setLabel(t(guildId, 'sug.field.title'))
      .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100)),
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('content').setLabel(t(guildId, 'sug.field.content'))
      .setStyle(TextInputStyle.Paragraph).setRequired(true).setMinLength(10).setMaxLength(2000)),
  );
}

async function handleNew(interaction, anon) {
  if (!settings.isEnabled(interaction.guildId, 'suggestions')) {
    return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'sug.error.disabled'))], flags: MessageFlags.Ephemeral });
  }
  const anonymous = anon === 'anon' && settings.get(interaction.guildId, 'suggestions').allowAnonymous;
  return interaction.showModal(modal(interaction.guildId, anonymous));
}

async function handleFormSubmit(interaction, anon) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const anonymous = anon === 'anon' && settings.get(interaction.guildId, 'suggestions').allowAnonymous;
    const s = await create(interaction.guild, interaction.member,
      interaction.fields.getTextInputValue('title'), interaction.fields.getTextInputValue('content'), anonymous);
    return interaction.editReply({ embeds: [quick.success(t(interaction.guildId, 'sug.created', { number: s.number, channel: `<#${s.channel_id}>` }))] });
  } catch (err) {
    return interaction.editReply({ embeds: [quick.error(err.message)] });
  }
}

function suggestionEmbed(guild, s, author) {
  const embed = new EmbedBuilder()
    .setColor(STATUS_COLOR[s.status])
    .setTitle(`#${s.number} • ${s.title}`.slice(0, 256))
    .setDescription(s.content.slice(0, 4000))
    .addFields(
      { name: t(guild.id, 'sug.field.status'), value: t(guild.id, `sug.status.${s.status}`), inline: true },
      { name: t(guild.id, 'sug.field.votes'), value: `👍 ${s.upvotes} • 👎 ${s.downvotes}`, inline: true },
    )
    .setTimestamp(new Date(s.created_at));
  if (s.anonymous) embed.setAuthor({ name: t(guild.id, 'sug.anonymous') });
  else if (author) embed.setAuthor({ name: author.username, iconURL: author.displayAvatarURL() });
  else embed.setAuthor({ name: s.user_tag || s.user_id });
  if (s.status !== 'pending') {
    embed.addFields({ name: t(guild.id, 'sug.field.decidedBy'), value: s.decided_by ? `<@${s.decided_by}>` : (s.decided_tag || '—'), inline: true });
    if (s.decision_reason) embed.addFields({ name: t(guild.id, 'mod.field.reason'), value: s.decision_reason.slice(0, 1024) });
  }
  return embed;
}

function suggestionButtons(guildId, s) {
  const closed = s.status !== 'pending';
  const votes = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`sg:up:${s.id}`).setLabel(String(s.upvotes)).setEmoji('👍').setStyle(ButtonStyle.Success).setDisabled(closed),
    new ButtonBuilder().setCustomId(`sg:down:${s.id}`).setLabel(String(s.downvotes)).setEmoji('👎').setStyle(ButtonStyle.Danger).setDisabled(closed),
  );
  if (closed) return [votes];
  const staff = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`sg:decide:${s.id}:approved`).setLabel(t(guildId, 'sug.button.approve')).setEmoji('✅').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`sg:decide:${s.id}:rejected`).setLabel(t(guildId, 'sug.button.reject')).setEmoji('⛔').setStyle(ButtonStyle.Secondary),
  );
  return [votes, staff];
}

/** Creates and publishes a suggestion. Used by the modal and by /sugerir. */
async function create(guild, member, title, content, anonymous = false) {
  if (!settings.isEnabled(guild.id, 'suggestions')) throw new Error(t(guild.id, 'sug.error.disabled'));
  const cfg = settings.get(guild.id, 'suggestions');
  const channel = cfg.channel ? guild.channels.cache.get(cfg.channel) : null;
  if (!channel?.isTextBased()) throw new Error(t(guild.id, 'sug.error.noChannel'));

  const s = repo.create({ guild_id: guild.id, user_id: member.id, user_tag: member.user.username, title: title.trim(), content: content.trim(), anonymous });
  let msg;
  try {
    msg = await channel.send({ embeds: [suggestionEmbed(guild, s, member.user)], components: suggestionButtons(guild.id, s) });
  } catch (err) {
    repo.remove(s.id);
    throw new Error(t(guild.id, 'sug.error.send', { error: err.message }));
  }
  repo.setMessage(s.id, channel.id, msg.id);
  if (cfg.createThread && msg.startThread) {
    await msg.startThread({ name: `#${s.number} ${s.title}`.slice(0, 100), autoArchiveDuration: 10080 }).catch(() => null);
  }
  stats.increment(guild.id, 'suggestions');
  bus.realtime(guild.id, 'suggestion:new', { id: s.id, number: s.number, title: s.title });
  await logs.log(guild, 'suggestions', {
    title: t(guild.id, 'sug.log.created', { number: s.number }),
    actorId: member.id,
    summary: `${s.title}${anonymous ? ` (${t(guild.id, 'sug.anonymous')})` : ''}`,
    fields: [{ name: t(guild.id, 'mod.field.user'), value: `<@${member.id}>`, inline: true }],
    data: { suggestionId: s.id },
  });
  return repo.find(s.id);
}

async function refreshMessage(guild, s) {
  if (!s.channel_id || !s.message_id) return;
  const channel = guild.channels.cache.get(s.channel_id);
  const msg = await channel?.messages?.fetch(s.message_id).catch(() => null);
  if (!msg) return;
  const author = s.anonymous ? null : await guild.client.users.fetch(s.user_id).catch(() => null);
  await msg.edit({ embeds: [suggestionEmbed(guild, s, author)], components: suggestionButtons(guild.id, s) }).catch(() => null);
}

async function handleVote(interaction, id, direction) {
  const s = repo.find(Number(id));
  if (!s || s.guild_id !== interaction.guildId) return interaction.reply({ content: '❌', flags: MessageFlags.Ephemeral });
  if (s.status !== 'pending') return interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'sug.error.closed'))], flags: MessageFlags.Ephemeral });
  const { result, suggestion } = repo.vote(s.id, interaction.user.id, direction === 'up' ? 1 : -1);
  const author = suggestion.anonymous ? null : await interaction.client.users.fetch(suggestion.user_id).catch(() => null);
  await interaction.update({ embeds: [suggestionEmbed(interaction.guild, suggestion, author)], components: suggestionButtons(interaction.guildId, suggestion) });
  await interaction.followUp({ content: t(interaction.guildId, `sug.vote.${result}`), flags: MessageFlags.Ephemeral }).catch(() => null);
  bus.realtime(interaction.guildId, 'suggestion:updated', { id: s.id });
}

function canDecide(member) {
  return hasAnyRole(member, settings.get(member.guild.id, 'suggestions').reviewerRoles, PermissionFlagsBits.ManageGuild);
}

async function handleDecideButton(interaction, id, status) {
  if (!canDecide(interaction.member)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'sug.error.noPermission'))], flags: MessageFlags.Ephemeral });
  return interaction.showModal(new ModalBuilder().setCustomId(`sg:decideform:${id}:${status}`)
    .setTitle(t(interaction.guildId, status === 'approved' ? 'sug.button.approve' : 'sug.button.reject')).addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel(t(interaction.guildId, 'mod.field.reason'))
        .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
    ));
}

async function handleDecideSubmit(interaction, id, status) {
  if (!canDecide(interaction.member)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'sug.error.noPermission'))], flags: MessageFlags.Ephemeral });
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    await decide(interaction.guild, Number(id), status, { id: interaction.user.id, tag: interaction.user.username }, interaction.fields.getTextInputValue('reason')?.trim() || null);
    return interaction.editReply({ embeds: [quick.success(t(interaction.guildId, 'sug.decided'))] });
  } catch (err) {
    return interaction.editReply({ embeds: [quick.error(err.message)] });
  }
}

/** Approves or rejects a suggestion (Discord or dashboard). */
async function decide(guild, id, status, actor, reason = null) {
  const s = repo.findInGuild(guild.id, id);
  if (!s) throw new Error(t(guild.id, 'sug.error.notFound'));
  if (s.status !== 'pending') throw new Error(t(guild.id, 'sug.error.closed'));
  repo.decide(id, { status, userId: actor.id, userTag: actor.tag, reason });
  const updated = repo.find(id);
  await refreshMessage(guild, updated);

  if (settings.get(guild.id, 'suggestions').dmOnDecision && !updated.anonymous) {
    const user = await guild.client.users.fetch(updated.user_id).catch(() => null);
    const embed = new EmbedBuilder().setColor(STATUS_COLOR[status])
      .setTitle(t(guild.id, `sug.dm.${status}`, { number: updated.number, server: guild.name }))
      .setDescription(`**${updated.title}**${reason ? `\n\n**${t(guild.id, 'mod.field.reason')}:** ${reason}` : ''}`);
    await user?.send({ embeds: [embed] }).catch(() => null);
  }
  bus.realtime(guild.id, 'suggestion:updated', { id, status });
  await logs.log(guild, 'suggestions', {
    title: t(guild.id, `sug.log.${status}`, { number: updated.number }),
    actorId: actor.id,
    targetId: updated.user_id,
    summary: updated.title,
    fields: [
      { name: t(guild.id, 'sug.field.decidedBy'), value: mentionWithTag(actor), inline: true },
      { name: t(guild.id, 'sug.field.votes'), value: `👍 ${updated.upvotes} • 👎 ${updated.downvotes}`, inline: true },
      ...(reason ? [{ name: t(guild.id, 'mod.field.reason'), value: reason }] : []),
    ],
    data: { suggestionId: id, status },
  });
  logger.debug(`Sugestão ${id} → ${status}`);
  return updated;
}

module.exports = { publishPanel, handleNew, handleFormSubmit, handleVote, handleDecideButton, handleDecideSubmit, create, decide };
