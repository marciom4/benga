'use strict';

/**
 * Central do atendimento: a mensagem com os botões da equipe dentro de cada ticket
 * e os botões do membro (sair/cancelar e como liberar a DM).
 */
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, UserSelectMenuBuilder, ModalBuilder, LabelBuilder,
  TextInputBuilder, TextInputStyle, ChannelType, EmbedBuilder, MessageFlags,
} = require('discord.js');
const repo = require('../database/repositories/tickets');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { quick } = require('../utils/messageBuilder');
const logger = require('../utils/logger')('tickets');

const tickets = () => require('./tickets');
const eph = (embed) => ({ embeds: [embed], flags: MessageFlags.Ephemeral });
const ts = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;

const fill = (text, vars) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));

/** Botões que ficam na mensagem de boas-vindas (para quem abriu). */
function memberRow(kind = 'ticket', extra = []) {
  return new ActionRowBuilder().addComponents(
    ...extra,
    new ButtonBuilder().setCustomId('tk:leave').setLabel(kind === 'store' ? 'Cancelar pedido / sair' : 'Sair ou cancelar').setEmoji('🚪').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tk:dmhelp').setLabel('Como liberar minha DM').setEmoji('📬').setStyle(ButtonStyle.Secondary),
  );
}

/** A central: resumo do atendimento + botões da equipe. */
function centralPayload(guild, ticket) {
  const cfg = settings.get(guild.id, 'tickets');
  const store = ticket.kind === 'store';
  const embed = new EmbedBuilder()
    .setColor(ticket.claimed_by ? 0x22c55e : 0x16a34a)
    .setAuthor({ name: `Central do atendimento • #${String(ticket.number).padStart(4, '0')}` })
    .setDescription([
      `**Atendente:** ${ticket.claimed_by ? `<@${ticket.claimed_by}>` : '_ninguém assumiu ainda_'}`,
      `**${store ? 'Tipo' : 'Categoria'}:** ${store ? '🛒 Compra na loja' : (ticket.category_name || '—')}`,
      `**Aberto por:** <@${ticket.opener_id}> ${ts(ticket.opened_at)}`,
      ticket.members?.length ? `**Também no ticket:** ${ticket.members.map((id) => `<@${id}>`).join(' ')}` : null,
    ].filter(Boolean).join('\n'))
    .setFooter({ text: 'Os botões abaixo são da equipe. "Chamar equipe" qualquer um no ticket pode usar.' });

  const claimed = !!ticket.claimed_by;
  const rows = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('tk:claim').setLabel(claimed ? 'Assumido' : 'Assumir').setEmoji('🙋').setStyle(ButtonStyle.Success).setDisabled(claimed),
      new ButtonBuilder().setCustomId('tk:transfer').setLabel('Transferir').setEmoji('🔁').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('tk:greet').setLabel('Saudar').setEmoji('👋').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('tk:close').setLabel('Finalizar').setEmoji('🔒').setStyle(ButtonStyle.Danger),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('tk:callmember').setLabel('Chamar membro').setEmoji('🔔').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('tk:callstaff').setLabel('Chamar equipe').setEmoji('📣').setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('tk:add').setLabel('Adicionar').setEmoji('➕').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('tk:remove').setLabel('Remover').setEmoji('➖').setStyle(ButtonStyle.Secondary),
      ...(store ? [] : [new ButtonBuilder().setCustomId('tk:move').setLabel('Mover').setEmoji('📂').setStyle(ButtonStyle.Secondary)]),
      new ButtonBuilder().setCustomId('tk:rename').setLabel('Renomear').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
    ),
  ];
  const replies = (cfg.quickReplies || []).slice(0, 25);
  if (replies.length) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('tk:quick').setPlaceholder('⚡ Respostas prontas da equipe')
      .addOptions(replies.map((r, i) => ({ label: r.label.slice(0, 100), value: String(i), description: r.content.replace(/\s+/g, ' ').slice(0, 100) })))));
  }
  return { embeds: [embed], components: rows, allowedMentions: { parse: [] } };
}

/** Atualiza a central do ticket (depois de assumir, transferir, adicionar...). */
async function refresh(guild, ticket) {
  const fresh = repo.tickets.find(ticket.id);
  if (!fresh?.control_message_id || !fresh.channel_id) return;
  const channel = guild.channels.cache.get(fresh.channel_id);
  const msg = channel?.isTextBased() ? await channel.messages.fetch(fresh.control_message_id).catch(() => null) : null;
  if (msg) await msg.edit(centralPayload(guild, fresh)).catch(() => null);
  bus.realtime(guild.id, 'ticket:updated', { id: fresh.id });
}

/** Ticket aberto deste canal + checagem de equipe. Responde e devolve null se não puder. */
async function staffTicket(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  if (!ticket) { await interaction.reply(eph(quick.error('Isto só funciona dentro de um ticket aberto.'))); return null; }
  if (!tickets().isStaff(interaction.member, ticket)) { await interaction.reply(eph(quick.error('Só a equipe do atendimento pode usar este botão.'))); return null; }
  return ticket;
}

// ───────────────────────────── Membro ─────────────────────────────

async function handleLeave(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  if (!ticket) return interaction.reply(eph(quick.error('Isto só funciona dentro de um ticket aberto.')));
  if (interaction.user.id === ticket.opener_id) {
    return interaction.reply({
      embeds: [quick.warning(ticket.kind === 'store'
        ? 'Quer mesmo **cancelar o pedido**? O canal será apagado. Se você já pagou, **não cancele**: espere a equipe confirmar.'
        : 'Quer mesmo **cancelar este ticket**? O canal será apagado e o atendimento termina.')],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tk:leaveok').setLabel('Sim, cancelar').setStyle(ButtonStyle.Danger))],
      flags: MessageFlags.Ephemeral,
    });
  }
  if (ticket.members.includes(interaction.user.id)) {
    await tickets().changeMembers(interaction.guild, interaction.channel, ticket, [interaction.user.id], 'remove', interaction.user);
    await interaction.reply(eph(quick.success('Você saiu do ticket.')));
    await interaction.channel.send({ embeds: [quick.info(`🚪 <@${interaction.user.id}> saiu do ticket.`)], allowedMentions: { parse: [] } }).catch(() => null);
    return refresh(interaction.guild, ticket);
  }
  return interaction.reply(eph(quick.error('Só quem abriu o ticket pode cancelar. A equipe finaliza pelo botão **Finalizar**.')));
}

async function handleLeaveConfirm(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  if (!ticket || ticket.opener_id !== interaction.user.id) return interaction.update({ embeds: [quick.error('Não foi possível cancelar.')], components: [] });
  await interaction.update({ embeds: [quick.warning('Cancelando...')], components: [] });
  await interaction.channel.send({ embeds: [quick.warning(`🚪 <@${interaction.user.id}> cancelou ${ticket.kind === 'store' ? 'o pedido' : 'o ticket'}. O canal será apagado em instantes.`)], allowedMentions: { parse: [] } }).catch(() => null);
  await tickets().closeTicket(interaction.guild, ticket, interaction.user, ticket.kind === 'store' ? 'Pedido cancelado pelo cliente' : 'Cancelado por quem abriu').catch((err) => logger.warn('Falha ao cancelar ticket', err.message));
  return null;
}

function handleDmHelp(interaction) {
  return interaction.reply(eph(new EmbedBuilder().setColor(0x22c55e).setTitle('📬 Como liberar sua DM')
    .setDescription('Com a DM liberada você recebe a **cópia do atendimento** e pode **avaliar** quem te atendeu.')
    .addFields(
      { name: '💻 No computador', value: '1. Clique com o botão direito no ícone do servidor.\n2. **Configurações de privacidade**.\n3. Ligue **Mensagens diretas**.' },
      { name: '📱 No celular', value: '1. Toque no nome do servidor (no topo).\n2. Desça até **Permitir mensagens diretas**.\n3. Ligue a opção.' },
      { name: 'Ainda não chega?', value: 'Confira em **Configurações → Conteúdo e social** se as mensagens de membros do servidor não estão bloqueadas.' },
    )));
}

// ───────────────────────────── Chamar ─────────────────────────────

async function handleCallMember(interaction) {
  const ticket = await staffTicket(interaction);
  if (!ticket) return null;
  const user = await interaction.client.users.fetch(ticket.opener_id).catch(() => null);
  const url = `https://discord.com/channels/${interaction.guildId}/${interaction.channelId}`;
  const sent = user ? await user.send({
    embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle('🔔 A equipe está te chamando')
      .setDescription(`Seu ${ticket.kind === 'store' ? 'pedido' : 'ticket'} **#${ticket.number}** em **${interaction.guild.name}** precisa de você.`)],
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url).setLabel('Ir para o atendimento'))],
  }).then(() => true).catch(() => false) : false;
  await interaction.reply({ content: `<@${ticket.opener_id}>`, embeds: [quick.info(`🔔 ${sent ? 'Chamei na DM e aqui.' : 'Chamei aqui (a DM está fechada).'} <@${interaction.user.id}> está te esperando.`)], allowedMentions: { users: [ticket.opener_id] } });
  return null;
}

async function handleCallStaff(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  if (!ticket) return interaction.reply(eph(quick.error('Isto só funciona dentro de um ticket aberto.')));
  const cfg = settings.get(interaction.guildId, 'tickets');
  const wait = Math.max(1, cfg.staffCallCooldownMinutes || 10) * 60_000;
  const left = (ticket.staff_called_at || 0) + wait - Date.now();
  if (left > 0) return interaction.reply(eph(quick.warning(`A equipe já foi chamada. Você pode chamar de novo ${ts(Date.now() + left)}.`)));
  repo.tickets.staffCalled(ticket.id);
  const roles = tickets().staffRolesFor(ticket).filter((r) => interaction.guild.roles.cache.has(r));
  const users = ticket.claimed_by ? [ticket.claimed_by] : [];
  const who = [...users.map((u) => `<@${u}>`), ...roles.map((r) => `<@&${r}>`)].join(' ');
  await interaction.reply({ content: who || undefined, embeds: [quick.info(`📣 <@${interaction.user.id}> está chamando a equipe neste atendimento.`)], allowedMentions: { users, roles } });
  return null;
}

// ───────────────────────────── Equipe ─────────────────────────────

async function handleGreet(interaction) {
  let ticket = await staffTicket(interaction);
  if (!ticket) return null;
  const cfg = settings.get(interaction.guildId, 'tickets');
  if (!ticket.claimed_by) { repo.tickets.claim(ticket.id, interaction.user.id); ticket = repo.tickets.find(ticket.id); }
  const text = fill(cfg.greetMessage, { user: `<@${ticket.opener_id}>`, staff: `<@${interaction.user.id}>`, server: interaction.guild.name, number: ticket.number });
  await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x22c55e).setAuthor({ name: interaction.member?.displayName || interaction.user.username, iconURL: interaction.user.displayAvatarURL() }).setDescription(text.slice(0, 4000))], allowedMentions: { users: [ticket.opener_id] } });
  return refresh(interaction.guild, ticket);
}

async function handleQuick(interaction) {
  const ticket = await staffTicket(interaction);
  if (!ticket) return null;
  const r = settings.get(interaction.guildId, 'tickets').quickReplies?.[Number(interaction.values[0])];
  if (!r) return interaction.reply(eph(quick.error('Resposta não encontrada. Atualize a lista no painel.')));
  const text = fill(r.content, { user: `<@${ticket.opener_id}>`, staff: `<@${interaction.user.id}>`, server: interaction.guild.name, number: ticket.number });
  await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x22c55e).setAuthor({ name: interaction.member?.displayName || interaction.user.username, iconURL: interaction.user.displayAvatarURL() }).setDescription(text.slice(0, 4000))], allowedMentions: { users: [ticket.opener_id] } });
  // Volta o menu ao estado inicial.
  await interaction.message.edit(centralPayload(interaction.guild, repo.tickets.find(ticket.id))).catch(() => null);
  return null;
}

async function handleTransfer(interaction) {
  const ticket = await staffTicket(interaction);
  if (!ticket) return null;
  return interaction.reply({ components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId('tk:transfersel').setPlaceholder('Para quem passar o atendimento?').setMinValues(1).setMaxValues(1))], flags: MessageFlags.Ephemeral });
}

async function handleTransferSelect(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  if (!ticket || !tickets().isStaff(interaction.member, ticket)) return interaction.update({ content: 'Só a equipe pode transferir.', components: [] });
  const target = await interaction.guild.members.fetch(interaction.values[0]).catch(() => null);
  if (!target || target.user.bot) return interaction.update({ content: 'Membro não encontrado.', components: [] });
  if (!tickets().isStaff(target, ticket)) return interaction.update({ content: `${target.displayName} não é da equipe deste atendimento.`, components: [] });
  if (ticket.claimed_by === target.id) return interaction.update({ content: 'O atendimento já está com essa pessoa.', components: [] });
  repo.tickets.claim(ticket.id, target.id);
  await interaction.update({ content: '✅ Atendimento transferido.', components: [] });
  await interaction.channel.send({ content: `<@${target.id}>`, embeds: [quick.info(`🔁 <@${interaction.user.id}> passou o atendimento para <@${target.id}>.`)], allowedMentions: { users: [target.id] } });
  await logs.log(interaction.guild, 'tickets', { title: `Ticket #${ticket.number} transferido`, actorId: interaction.user.id, summary: `${interaction.user.username} → ${target.user.username}`, data: { ticketId: ticket.id } }).catch(() => null);
  return refresh(interaction.guild, ticket);
}

async function handleMove(interaction) {
  const ticket = await staffTicket(interaction);
  if (!ticket) return null;
  const cats = repo.categories.listByGuild(interaction.guildId).filter((c) => c.id !== ticket.category_id).slice(0, 25);
  if (!cats.length) return interaction.reply(eph(quick.warning('Não há outra categoria de ticket para onde mover.')));
  return interaction.reply({
    components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('tk:movesel').setPlaceholder('Mover para qual categoria?')
      .addOptions(cats.map((c) => { const o = { label: c.name.slice(0, 100), value: String(c.id) }; if (c.description) o.description = c.description.slice(0, 100); return o; })))],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleMoveSelect(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  if (!ticket || !tickets().isStaff(interaction.member, ticket)) return interaction.update({ content: 'Só a equipe pode mover.', components: [] });
  const cat = repo.categories.find(Number(interaction.values[0]));
  if (!cat || cat.guild_id !== interaction.guildId) return interaction.update({ content: 'Categoria não encontrada.', components: [] });
  await interaction.update({ content: 'Movendo...', components: [] });
  const channel = interaction.channel;
  const old = tickets().staffRolesFor(ticket);
  try {
    const parent = cat.parent_id && interaction.guild.channels.cache.get(cat.parent_id)?.type === ChannelType.GuildCategory ? cat.parent_id : null;
    if (parent && channel.parentId !== parent) await channel.setParent(parent, { lockPermissions: false });
    const allow = { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true, EmbedLinks: true, ManageMessages: true };
    for (const r of cat.support_roles.filter((id) => interaction.guild.roles.cache.has(id))) await channel.permissionOverwrites.edit(r, allow);
    for (const r of old.filter((id) => !cat.support_roles.includes(id))) await channel.permissionOverwrites.delete(r).catch(() => null);
  } catch (err) {
    return interaction.editReply({ content: `Não consegui mover: ${err.message}` });
  }
  repo.tickets.setCategory(ticket.id, cat.id, cat.name);
  await interaction.editReply({ content: '✅ Ticket movido.' });
  const roles = cat.support_roles.filter((r) => interaction.guild.roles.cache.has(r));
  await channel.send({ content: roles.map((r) => `<@&${r}>`).join(' ') || undefined, embeds: [quick.info(`📂 <@${interaction.user.id}> moveu o ticket de **${ticket.category_name || '—'}** para **${cat.name}**.`)], allowedMentions: { roles } });
  await logs.log(interaction.guild, 'tickets', { title: `Ticket #${ticket.number} movido`, actorId: interaction.user.id, summary: `${ticket.category_name || '—'} → ${cat.name}`, data: { ticketId: ticket.id } }).catch(() => null);
  return refresh(interaction.guild, ticket);
}

async function handleRename(interaction) {
  const ticket = await staffTicket(interaction);
  if (!ticket) return null;
  return interaction.showModal(new ModalBuilder().setCustomId('tk:renameform').setTitle('Trocar o nome do canal').addLabelComponents(
    new LabelBuilder().setLabel('Novo nome').setDescription('Letras, números e traços. Ex.: suporte-joao')
      .setTextInputComponent(new TextInputBuilder().setCustomId('name').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(90).setValue(interaction.channel.name.slice(0, 90))),
  ));
}

async function handleRenameSubmit(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  if (!ticket || !tickets().isStaff(interaction.member, ticket)) return interaction.reply(eph(quick.error('Só a equipe pode renomear.')));
  const name = tickets().sanitizeName(interaction.fields.getTextInputValue('name'));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  // O Discord só deixa renomear um canal 2 vezes a cada 10 minutos.
  const result = await Promise.race([
    interaction.channel.setName(name).then(() => 'ok').catch((err) => err.message),
    new Promise((r) => { setTimeout(() => r('limit'), 8000).unref?.(); }),
  ]);
  if (result === 'limit') return interaction.editReply({ embeds: [quick.warning('O Discord só deixa trocar o nome de um canal 2 vezes a cada 10 minutos. O nome novo entra assim que liberar.')] });
  if (result !== 'ok') return interaction.editReply({ embeds: [quick.error(`Não consegui trocar o nome: ${result}`)] });
  return interaction.editReply({ embeds: [quick.success(`Nome trocado para **#${name}**.`)] });
}


module.exports = {
  memberRow, centralPayload, refresh, fill,
  handleLeave, handleLeaveConfirm, handleDmHelp, handleCallMember, handleCallStaff, handleGreet, handleQuick,
  handleTransfer, handleTransferSelect, handleMove, handleMoveSelect, handleRename, handleRenameSubmit,
};
