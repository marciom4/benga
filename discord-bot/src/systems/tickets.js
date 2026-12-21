'use strict';

const { mention, mentionWithTag, isUserId } = require('../utils/mention');

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, UserSelectMenuBuilder, ModalBuilder,
  TextInputBuilder, TextInputStyle, ChannelType, PermissionFlagsBits, AttachmentBuilder, EmbedBuilder, MessageFlags,
} = require('discord.js');
const repo = require('../database/repositories/tickets');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { t } = require('../utils/i18n');
const { buildTranscript, fetchAllMessages, saveTranscript } = require('../utils/transcript');
const { formatDuration, discordTs } = require('../utils/time');
const { isAdmin } = require('../utils/permissions');
const logger = require('../utils/logger')('tickets');

const creating = new Set(); // `${guildId}:${userId}` guard against double clicks
const closing = new Set(); // ticket ids being closed

const STAFF_PERMS = [
  PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ManageMessages,
];
const MEMBER_PERMS = [
  PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks,
];

const lang = (guildId) => settings.get(guildId, 'general').language;

// ───────────────────────────── Panels ─────────────────────────────

function buildPanelMessage(panel, categories, guild = null) {
  const components = [];
  if (categories.length) {
    if (panel.style === 'select') {
      const menu = new StringSelectMenuBuilder()
        .setCustomId(`tk:select:${panel.id}`)
        .setPlaceholder(panel.placeholder || 'Selecione uma categoria')
        .setMinValues(1).setMaxValues(1);
      for (const c of categories.slice(0, 25)) {
        const opt = { label: c.name.slice(0, 100), value: String(c.id) };
        if (c.description) opt.description = c.description.slice(0, 100);
        if (c.emoji) opt.emoji = c.emoji;
        menu.addOptions(opt);
      }
      components.push(new ActionRowBuilder().addComponents(menu));
    } else {
      let row = new ActionRowBuilder();
      for (const c of categories.slice(0, 20)) {
        if (row.components.length === 5) { components.push(row); row = new ActionRowBuilder(); }
        const btn = new ButtonBuilder().setCustomId(`tk:open:${c.id}`).setLabel(c.name.slice(0, 80)).setStyle(ButtonStyle[c.button_style] || ButtonStyle.Primary);
        if (c.emoji) {
          try { btn.setEmoji(c.emoji); } catch { /* ignore invalid emoji */ }
        }
        row.addComponents(btn);
      }
      if (row.components.length) components.push(row);
    }
  }
  return buildMessage(panel.message, guild ? buildContext({ guild }) : {}, { components });
}

/** Sends (or edits) the panel message in its channel. */
async function publishPanel(guild, panelId) {
  const panel = repo.panels.find(guild.id, panelId);
  if (!panel) throw new Error('Painel não encontrado.');
  if (!panel.channel_id) throw new Error('Defina o canal do painel antes de publicar.');
  const categories = repo.categories.listByPanel(panel.id);
  if (!categories.length) throw new Error('Adicione pelo menos uma categoria ao painel antes de publicar.');
  const channel = guild.channels.cache.get(panel.channel_id);
  if (!channel?.isTextBased()) throw new Error('Canal do painel inválido ou inacessível.');
  const payload = buildPanelMessage(panel, categories, guild);

  if (panel.message_id) {
    const existing = await channel.messages.fetch(panel.message_id).catch(() => null);
    if (existing) {
      await existing.edit(payload);
      return existing;
    }
  }
  const msg = await channel.send(payload);
  repo.panels.setMessage(panel.id, channel.id, msg.id);
  return msg;
}

async function deletePanelMessage(guild, panel) {
  if (!panel?.channel_id || !panel.message_id) return;
  const channel = guild.channels.cache.get(panel.channel_id);
  const msg = await channel?.messages?.fetch(panel.message_id).catch(() => null);
  await msg?.delete().catch(() => null);
}

// ───────────────────────────── Opening ─────────────────────────────

function staffRolesFor(ticket) {
  if (ticket.kind === 'store') return settings.get(ticket.guild_id, 'store').staffRoles || [];
  const category = ticket.category_id ? repo.categories.find(ticket.category_id) : null;
  return category?.support_roles || [];
}

function isStaff(member, ticket) {
  if (!member) return false;
  if (isAdmin(member) || member.permissions.has(PermissionFlagsBits.ManageChannels)) return true;
  return staffRolesFor(ticket).some((r) => member.roles.cache.has(r));
}

function sanitizeName(str) {
  return String(str).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'ticket';
}

/** Validates whether a member can open a ticket in a category. Returns an error key or null. */
function checkCanOpen(member, category) {
  const guildId = member.guild.id;
  if (!settings.isEnabled(guildId, 'tickets')) return 'tickets.error.disabled';
  const cfg = settings.get(guildId, 'tickets');
  if (cfg.blacklistRoles.some((r) => member.roles.cache.has(r))) return 'tickets.error.blacklisted';
  if (repo.tickets.countOpenByUser(guildId, member.id) >= cfg.maxOpenPerUser) return 'tickets.error.limit';
  if (!category) return 'tickets.error.categoryNotFound';
  return null;
}

function questionsModal(category) {
  const modal = new ModalBuilder().setCustomId(`tk:form:${category.id}`).setTitle(category.name.slice(0, 45));
  for (const [i, q] of category.questions.slice(0, 5).entries()) {
    const input = new TextInputBuilder()
      .setCustomId(`q${i}`)
      .setLabel(q.label.slice(0, 45))
      .setStyle(q.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(!!q.required)
      .setMaxLength(Math.min(4000, q.max_length || 400));
    if (q.min_length) input.setMinLength(Math.min(q.min_length, q.max_length || 400));
    if (q.placeholder) input.setPlaceholder(q.placeholder.slice(0, 100));
    modal.addComponents(new ActionRowBuilder().addComponents(input));
  }
  return modal;
}

/** Entry point for buttons / select menus that open a ticket. */
async function handleOpenRequest(interaction, categoryId) {
  const category = repo.categories.find(Number(categoryId));
  if (!category || category.guild_id !== interaction.guildId) {
    return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.categoryNotFound'))], flags: MessageFlags.Ephemeral });
  }
  const problem = checkCanOpen(interaction.member, category);
  if (problem) {
    return interaction.reply({ embeds: [quick.error(t(interaction.guildId, problem, { max: settings.get(interaction.guildId, 'tickets').maxOpenPerUser }))], flags: MessageFlags.Ephemeral });
  }
  if (category.questions.length) return interaction.showModal(questionsModal(category));

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  return finishOpen(interaction, category, []);
}

async function handleFormSubmit(interaction, categoryId) {
  const category = repo.categories.find(Number(categoryId));
  if (!category) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.categoryNotFound'))], flags: MessageFlags.Ephemeral });
  const answers = category.questions.slice(0, 5).map((q, i) => ({
    question: q.label,
    answer: interaction.fields.getTextInputValue(`q${i}`) || '—',
  }));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const problem = checkCanOpen(interaction.member, category);
  if (problem) return interaction.editReply({ embeds: [quick.error(t(interaction.guildId, problem, { max: settings.get(interaction.guildId, 'tickets').maxOpenPerUser }))] });
  return finishOpen(interaction, category, answers);
}

async function finishOpen(interaction, category, answers) {
  const key = `${interaction.guildId}:${interaction.user.id}`;
  if (creating.has(key)) return interaction.editReply({ embeds: [quick.warning(t(interaction.guildId, 'tickets.error.inProgress'))] });
  creating.add(key);
  try {
    const { channel } = await createTicket(interaction.guild, interaction.member, category, answers);
    return interaction.editReply({ embeds: [quick.success(t(interaction.guildId, 'tickets.created', { channel: `<#${channel.id}>` }))] });
  } catch (err) {
    logger.error('Erro ao criar ticket', err);
    return interaction.editReply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.create', { error: err.message }))] });
  } finally {
    creating.delete(key);
  }
}

function controlRow(guildId, claimed = false) {
  const l = lang(guildId);
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tk:close').setLabel(t(l, 'tickets.button.close')).setEmoji('🔒').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('tk:claim').setLabel(t(l, claimed ? 'tickets.button.claimed' : 'tickets.button.claim')).setEmoji('🙋').setStyle(ButtonStyle.Success).setDisabled(claimed),
    new ButtonBuilder().setCustomId('tk:add').setLabel(t(l, 'tickets.button.add')).setEmoji('➕').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tk:remove').setLabel(t(l, 'tickets.button.remove')).setEmoji('➖').setStyle(ButtonStyle.Secondary),
  );
}

/** Creates the ticket channel and database record. */
async function createTicket(guild, member, category, answers = [], opts = {}) {
  const cfg = settings.get(guild.id, 'tickets');
  const me = guild.members.me;
  const kind = opts.kind || 'ticket';
  const ticket = repo.tickets.create({
    guild_id: guild.id, category_id: category.id ?? null, category_name: category.name, panel_id: category.panel_id ?? null,
    opener_id: member.id, opener_tag: member.user.username, answers, kind,
  });

  const name = sanitizeName(category.naming
    .replace(/\{number\}/g, String(ticket.number).padStart(4, '0'))
    .replace(/\{user\}/g, member.user.username)
    .replace(/\{category\}/g, category.name));

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: me.id, allow: [...STAFF_PERMS, PermissionFlagsBits.ManageChannels] },
    { id: member.id, allow: MEMBER_PERMS },
    ...category.support_roles.filter((r) => guild.roles.cache.has(r)).map((r) => ({ id: r, allow: STAFF_PERMS })),
  ];

  const parent = category.parent_id && guild.channels.cache.get(category.parent_id)?.type === ChannelType.GuildCategory ? category.parent_id : null;
  let channel;
  try {
    channel = await guild.channels.create({
      name,
      type: ChannelType.GuildText,
      parent,
      permissionOverwrites: overwrites,
      topic: `Ticket #${ticket.number} • ${category.name} • ${member.user.username} (${member.id})`,
      reason: `Ticket #${ticket.number} aberto por ${member.user.username}`,
    });
  } catch (err) {
    repo.tickets.remove(ticket.id);
    throw err;
  }
  repo.tickets.setChannel(ticket.id, channel.id);
  ticket.channel_id = channel.id;

  const ctx = buildContext({ member, guild, channel, extra: { 'ticket.number': ticket.number, category: category.name } });
  const central = require('./ticketCentral');
  const welcome = buildMessage(category.welcome, ctx, { components: [central.memberRow(kind, opts.memberButtons || [])] });
  if (opts.extraEmbeds?.length) welcome.embeds = [...(welcome.embeds || []), ...opts.extraEmbeds].slice(0, 10);
  if (answers.length) {
    const answersEmbed = new EmbedBuilder().setColor(0x22c55e).setTitle(t(guild.id, 'tickets.answers'))
      .addFields(answers.slice(0, 25).map((a) => ({ name: a.question.slice(0, 256), value: (a.answer || '—').slice(0, 1024) })));
    welcome.embeds = [...(welcome.embeds || []), answersEmbed].slice(0, 10);
  }
  const mentions = [];
  if (cfg.pingOpener) mentions.push(`<@${member.id}>`);
  if (cfg.pingSupport) mentions.push(...category.support_roles.map((r) => `<@&${r}>`));
  if (mentions.length) {
    welcome.content = `${mentions.join(' ')}${welcome.content && welcome.content !== '​' ? `\n${welcome.content}` : ''}`;
    welcome.allowedMentions = { users: [member.id], roles: cfg.pingSupport ? category.support_roles : [] };
  }
  const sent = await channel.send(welcome);
  await sent.pin().catch(() => null);
  const panelMsg = await channel.send(central.centralPayload(guild, ticket)).catch((err) => { logger.warn('Falha ao enviar a central do ticket', err.message); return null; });
  if (panelMsg) { repo.tickets.setControl(ticket.id, panelMsg.id); ticket.control_message_id = panelMsg.id; }

  stats.increment(guild.id, 'tickets_opened');
  bus.realtime(guild.id, 'ticket:opened', { id: ticket.id, number: ticket.number, opener: member.user.username, category: category.name });
  await logs.log(guild, 'tickets', {
    title: t(guild.id, 'tickets.log.opened', { number: ticket.number }),
    actorId: member.id,
    summary: t(guild.id, 'tickets.log.openedSummary', { user: member.user.username, number: ticket.number, category: category.name }),
    fields: [
      { name: t(guild.id, 'tickets.field.user'), value: `<@${member.id}>`, inline: true },
      { name: t(guild.id, 'tickets.field.category'), value: category.name, inline: true },
      { name: t(guild.id, 'tickets.field.channel'), value: `<#${channel.id}>`, inline: true },
    ],
    data: { ticketId: ticket.id, number: ticket.number },
  });
  return { ticket, channel };
}

// ───────────────────────────── Actions ─────────────────────────────

function ticketFromInteraction(interaction) {
  const ticket = repo.tickets.findByChannel(interaction.channelId);
  return ticket && ticket.status === 'open' ? ticket : null;
}

async function handleClaim(interaction) {
  const ticket = ticketFromInteraction(interaction);
  if (!ticket) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.notTicket'))], flags: MessageFlags.Ephemeral });
  if (!isStaff(interaction.member, ticket)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.staffOnly'))], flags: MessageFlags.Ephemeral });
  if (ticket.claimed_by) return interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'tickets.error.alreadyClaimed', { user: `<@${ticket.claimed_by}>` }))], flags: MessageFlags.Ephemeral });

  repo.tickets.claim(ticket.id, interaction.user.id);
  if (interaction.isButton() && interaction.message.id === ticket.control_message_id) {
    await interaction.update(require('./ticketCentral').centralPayload(interaction.guild, repo.tickets.find(ticket.id))).catch(() => null);
    await interaction.channel.send({ embeds: [quick.success(t(interaction.guildId, 'tickets.claimed', { user: `<@${interaction.user.id}>` }))] });
  } else if (interaction.isButton()) {
    const style = require('../utils/embedStyle');
    const rows = style.rowsOf(interaction.message);
    rows[0] = controlRow(interaction.guildId, true).toJSON();
    await interaction.update({ components: style.withRows(interaction.message, rows) }).catch(() => null);
    await interaction.channel.send({ embeds: [quick.success(t(interaction.guildId, 'tickets.claimed', { user: `<@${interaction.user.id}>` }))] });
  } else {
    await interaction.reply({ embeds: [quick.success(t(interaction.guildId, 'tickets.claimed', { user: `<@${interaction.user.id}>` }))] });
  }
  bus.realtime(interaction.guildId, 'ticket:updated', { id: ticket.id });
  await logs.log(interaction.guild, 'tickets', {
    title: t(interaction.guildId, 'tickets.log.claimed', { number: ticket.number }),
    actorId: interaction.user.id,
    summary: t(interaction.guildId, 'tickets.log.claimedSummary', { user: interaction.user.username, number: ticket.number }),
    data: { ticketId: ticket.id },
  });
}

async function handleMemberPrompt(interaction, mode) {
  const ticket = ticketFromInteraction(interaction);
  if (!ticket) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.notTicket'))], flags: MessageFlags.Ephemeral });
  if (!isStaff(interaction.member, ticket)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.staffOnly'))], flags: MessageFlags.Ephemeral });
  const menu = new UserSelectMenuBuilder().setCustomId(`tk:${mode}sel`).setMinValues(1).setMaxValues(10)
    .setPlaceholder(t(interaction.guildId, mode === 'add' ? 'tickets.selectAdd' : 'tickets.selectRemove'));
  return interaction.reply({ components: [new ActionRowBuilder().addComponents(menu)], flags: MessageFlags.Ephemeral });
}

/** Adds or removes members from a ticket. `userIds` array. */
async function changeMembers(guild, channel, ticket, userIds, mode, actor) {
  const members = new Set(ticket.members);
  const changed = [];
  for (const id of userIds) {
    if (id === ticket.opener_id || id === guild.members.me.id) continue;
    if (mode === 'add') {
      await channel.permissionOverwrites.edit(id, {
        ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true, EmbedLinks: true,
      });
      members.add(id);
    } else {
      await channel.permissionOverwrites.delete(id).catch(() => null);
      members.delete(id);
    }
    changed.push(id);
  }
  repo.tickets.setMembers(ticket.id, [...members]);
  if (changed.length) {
    await logs.log(guild, 'tickets', {
      title: t(guild.id, mode === 'add' ? 'tickets.log.memberAdded' : 'tickets.log.memberRemoved', { number: ticket.number }),
      actorId: actor.id,
      summary: `${changed.map((id) => `<@${id}>`).join(', ')} — ticket #${ticket.number}`,
      data: { ticketId: ticket.id, users: changed },
    });
  }
  return changed;
}

async function handleMemberSelect(interaction, mode) {
  const refresh = () => { const tk = ticketFromInteraction(interaction); if (tk) require('./ticketCentral').refresh(interaction.guild, tk).catch(() => null); };
  const ticket = ticketFromInteraction(interaction);
  if (!ticket) return interaction.update({ content: t(interaction.guildId, 'tickets.error.notTicket'), components: [] });
  if (!isStaff(interaction.member, ticket)) return interaction.update({ content: t(interaction.guildId, 'tickets.error.staffOnly'), components: [] });
  const changed = await changeMembers(interaction.guild, interaction.channel, ticket, interaction.values, mode, interaction.user);
  await interaction.update({ content: changed.length ? '✅' : t(interaction.guildId, 'tickets.noChanges'), components: [] });
  if (changed.length) {
    await interaction.channel.send({
      embeds: [quick.info(t(interaction.guildId, mode === 'add' ? 'tickets.membersAdded' : 'tickets.membersRemoved', {
        users: changed.map((id) => `<@${id}>`).join(', '), by: `<@${interaction.user.id}>`,
      }))],
    });
    refresh();
  }
}

function canClose(member, ticket) {
  if (isStaff(member, ticket)) return true;
  return member.id === ticket.opener_id && settings.get(member.guild.id, 'tickets').allowMemberClose;
}

async function handleCloseButton(interaction) {
  const ticket = ticketFromInteraction(interaction);
  if (!ticket) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.notTicket'))], flags: MessageFlags.Ephemeral });
  if (!canClose(interaction.member, ticket)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.cannotClose'))], flags: MessageFlags.Ephemeral });
  const required = settings.get(interaction.guildId, 'tickets').requireCloseReason;
  const modal = new ModalBuilder().setCustomId('tk:closeform').setTitle(t(interaction.guildId, 'tickets.closeTitle')).addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('reason').setLabel(t(interaction.guildId, 'tickets.closeReason'))
      .setStyle(TextInputStyle.Paragraph).setRequired(required).setMaxLength(500)),
  );
  return interaction.showModal(modal);
}

async function handleCloseSubmit(interaction) {
  const ticket = ticketFromInteraction(interaction);
  if (!ticket) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.notTicket'))], flags: MessageFlags.Ephemeral });
  if (!canClose(interaction.member, ticket)) return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'tickets.error.cannotClose'))], flags: MessageFlags.Ephemeral });
  const reason = interaction.fields.getTextInputValue('reason')?.trim() || null;
  await interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'tickets.closing', { seconds: settings.get(interaction.guildId, 'tickets').closeDelaySeconds }))] });
  await closeTicket(interaction.guild, ticket, interaction.user, reason).catch(async (err) => {
    logger.error('Erro ao fechar ticket', err);
    await interaction.followUp({ embeds: [quick.error(err.message)] }).catch(() => null);
  });
}

/**
 * Closes a ticket: transcript, logs, DM with rating and channel deletion.
 * Used by the button, the /ticket command and the dashboard.
 */
async function closeTicket(guild, ticket, closer, reason = null) {
  if (closing.has(ticket.id)) throw new Error(t(guild.id, 'tickets.error.alreadyClosing'));
  closing.add(ticket.id);
  try {
    const cfg = settings.get(guild.id, 'tickets');
    const general = settings.get(guild.id, 'general');
    const channel = ticket.channel_id ? guild.channels.cache.get(ticket.channel_id) : null;

    let transcriptFile = null;
    let html = null;
    let messageCount = 0;
    if (channel) {
      const messages = await fetchAllMessages(channel).catch(() => []);
      messageCount = messages.length;
      html = buildTranscript({ guild, channel, ticket, messages, timezone: general.timezone, language: general.language });
      transcriptFile = saveTranscript(guild.id, ticket.id, html);
    }

    repo.tickets.close(ticket.id, { closedBy: closer.id, reason, transcriptFile, messageCount });
    if (ticket.kind === 'store') await require('./store').onTicketClosed(guild, ticket, closer).catch(() => null);
    stats.increment(guild.id, 'tickets_closed');
    bus.realtime(guild.id, 'ticket:closed', { id: ticket.id, number: ticket.number, by: closer.username });

    const duration = formatDuration(Date.now() - ticket.opened_at, general.language);
    const fields = [
      { name: t(guild.id, 'tickets.field.openedBy'), value: `<@${ticket.opener_id}>`, inline: true },
      { name: t(guild.id, 'tickets.field.closedBy'), value: mention(closer), inline: true },
      { name: t(guild.id, 'tickets.field.claimedBy'), value: ticket.claimed_by ? `<@${ticket.claimed_by}>` : '—', inline: true },
      { name: t(guild.id, 'tickets.field.category'), value: ticket.category_name || '—', inline: true },
      { name: t(guild.id, 'tickets.field.duration'), value: duration, inline: true },
      { name: t(guild.id, 'tickets.field.messages'), value: String(messageCount), inline: true },
      { name: t(guild.id, 'tickets.field.reason'), value: reason || t(guild.id, 'mod.noReason') },
    ];
    const fileName = `transcript-${ticket.number}.html`;
    const files = html ? [new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: fileName })] : [];

    // Transcript channel (dedicated) or the tickets log channel.
    const transcriptChannel = cfg.transcriptChannel ? guild.channels.cache.get(cfg.transcriptChannel) : null;
    if (transcriptChannel?.isTextBased() && html) {
      await transcriptChannel.send({
        embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle(t(guild.id, 'tickets.log.closed', { number: ticket.number })).addFields(fields).setTimestamp(new Date())],
        files,
        allowedMentions: { parse: [] },
      }).catch((err) => logger.warn('Falha ao enviar transcript', err.message));
    }
    await logs.log(guild, 'tickets', {
      title: t(guild.id, 'tickets.log.closed', { number: ticket.number }),
      actorId: closer.id,
      targetId: ticket.opener_id,
      summary: t(guild.id, 'tickets.log.closedSummary', { user: closer.username, number: ticket.number }),
      fields,
      files: transcriptChannel ? [] : (html ? [new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: fileName })] : []),
      data: { ticketId: ticket.id, reason },
    });

    // DM the opener with transcript and rating (only the person who opened the ticket).
    const opener = await guild.client.users.fetch(ticket.opener_id).catch(() => null);
    if (opener && (cfg.dmTranscript || cfg.ratingEnabled)) {
      const dmEmbed = new EmbedBuilder().setColor(0x22c55e)
        .setTitle(t(guild.id, 'tickets.dm.title', { number: ticket.number, server: guild.name }))
        .setDescription(t(guild.id, cfg.ratingEnabled ? 'tickets.dm.descriptionRate' : 'tickets.dm.description'))
        .addFields(fields.filter((f) => f.name !== t(guild.id, 'tickets.field.messages')))
        .setTimestamp(new Date());
      const components = [];
      if (cfg.ratingEnabled) {
        const row = new ActionRowBuilder();
        for (let i = 1; i <= 5; i++) {
          row.addComponents(new ButtonBuilder().setCustomId(`tk:rate:${ticket.id}:${i}`).setLabel('⭐'.repeat(i)).setStyle(i >= 4 ? ButtonStyle.Success : ButtonStyle.Secondary));
        }
        components.push(row);
      }
      await opener.send({
        embeds: [dmEmbed],
        files: cfg.dmTranscript && html ? [new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: fileName })] : [],
        components,
      }).catch(() => null);
    }

    if (channel) {
      const delay = Math.max(0, cfg.closeDelaySeconds) * 1000;
      setTimeout(() => {
        channel.delete(`Ticket #${ticket.number} fechado por ${closer.username}`).catch((err) => logger.warn('Falha ao excluir canal do ticket', err.message));
      }, delay);
    }
    return repo.tickets.find(ticket.id);
  } finally {
    closing.delete(ticket.id);
  }
}

// ───────────────────────────── Rating ─────────────────────────────

async function handleRateButton(interaction, ticketId, stars) {
  const ticket = repo.tickets.find(Number(ticketId));
  if (!ticket || ticket.opener_id !== interaction.user.id) return interaction.reply({ content: '❌', flags: MessageFlags.Ephemeral });
  if (ticket.rating) return interaction.reply({ content: t(ticket.guild_id, 'tickets.rating.already'), flags: MessageFlags.Ephemeral });
  const modal = new ModalBuilder().setCustomId(`tk:ratec:${ticket.id}:${stars}`).setTitle(t(ticket.guild_id, 'tickets.rating.title', { stars })).addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('comment').setLabel(t(ticket.guild_id, 'tickets.rating.comment'))
      .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)),
  );
  return interaction.showModal(modal);
}

async function handleRateSubmit(interaction, ticketId, starsRaw) {
  const stars = Math.min(5, Math.max(1, Number(starsRaw)));
  const ticket = repo.tickets.find(Number(ticketId));
  if (!ticket || ticket.opener_id !== interaction.user.id) return interaction.reply({ content: '❌', flags: MessageFlags.Ephemeral });
  if (ticket.rating) return interaction.reply({ content: t(ticket.guild_id, 'tickets.rating.already'), flags: MessageFlags.Ephemeral });
  const comment = interaction.fields.getTextInputValue('comment')?.trim() || null;
  repo.tickets.rate(ticket.id, stars, comment);

  if (interaction.isFromMessage()) {
    await interaction.update({ components: [] }).catch(() => null);
    await interaction.followUp({ content: t(ticket.guild_id, 'tickets.rating.thanks', { stars: '⭐'.repeat(stars) }) }).catch(() => null);
  } else {
    await interaction.reply({ content: t(ticket.guild_id, 'tickets.rating.thanks', { stars: '⭐'.repeat(stars) }) });
  }

  const guild = interaction.client.guilds.cache.get(ticket.guild_id);
  if (!guild) return;
  bus.realtime(guild.id, 'ticket:rated', { id: ticket.id, rating: stars });
  const cfg = settings.get(guild.id, 'tickets');
  const embed = new EmbedBuilder().setColor(stars >= 4 ? 0x22c55e : stars === 3 ? 0xf59e0b : 0xef4444)
    .setTitle(t(guild.id, 'tickets.rating.logTitle', { number: ticket.number }))
    .addFields(
      { name: t(guild.id, 'tickets.field.user'), value: `<@${ticket.opener_id}>`, inline: true },
      { name: t(guild.id, 'tickets.rating.stars'), value: '⭐'.repeat(stars), inline: true },
      { name: t(guild.id, 'tickets.field.claimedBy'), value: ticket.claimed_by ? `<@${ticket.claimed_by}>` : '—', inline: true },
      ...(comment ? [{ name: t(guild.id, 'tickets.rating.comment'), value: comment }] : []),
    ).setTimestamp(new Date());
  const channel = cfg.ratingChannel ? guild.channels.cache.get(cfg.ratingChannel) : null;
  if (channel?.isTextBased()) await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  await logs.log(guild, 'tickets', {
    title: t(guild.id, 'tickets.rating.logTitle', { number: ticket.number }),
    actorId: ticket.opener_id,
    summary: `${'⭐'.repeat(stars)}${comment ? ` — ${comment}` : ''}`,
    data: { ticketId: ticket.id, rating: stars },
  });
}

/** Marks a ticket as closed if its channel is deleted manually. */
async function onChannelDeleted(channel) {
  const ticket = repo.tickets.findByChannel(channel.id);
  if (!ticket || ticket.status !== 'open' || closing.has(ticket.id)) return;
  repo.tickets.close(ticket.id, { closedBy: null, reason: t(channel.guild.id, 'tickets.channelDeleted'), transcriptFile: null, messageCount: 0 });
  if (ticket.kind === 'store') await require('./store').onTicketClosed(channel.guild, ticket, null).catch(() => null);
  stats.increment(channel.guild.id, 'tickets_closed');
  bus.realtime(channel.guild.id, 'ticket:closed', { id: ticket.id, number: ticket.number });
  await logs.log(channel.guild, 'tickets', {
    title: t(channel.guild.id, 'tickets.log.closed', { number: ticket.number }),
    summary: t(channel.guild.id, 'tickets.channelDeleted'),
    data: { ticketId: ticket.id },
  });
}

/** Counts a message inside a ticket channel (for activity, not stored). */
const ticketInfo = (ticket, guildId) => [
  { name: t(guildId, 'tickets.field.openedBy'), value: `<@${ticket.opener_id}>`, inline: true },
  { name: t(guildId, 'tickets.field.category'), value: ticket.category_name || '—', inline: true },
  { name: t(guildId, 'tickets.field.openedAt'), value: discordTs(ticket.opened_at, 'R'), inline: true },
];

module.exports = {
  sanitizeName, staffRolesFor,
  buildPanelMessage, publishPanel, deletePanelMessage, createTicket, closeTicket, changeMembers, isStaff, canClose,
  handleOpenRequest, handleFormSubmit, handleClaim, handleMemberPrompt, handleMemberSelect, handleCloseButton,
  handleCloseSubmit, handleRateButton, handleRateSubmit, onChannelDeleted, ticketFromInteraction, ticketInfo,
};
