'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder,
  FileUploadBuilder, EmbedBuilder, MessageFlags, PermissionFlagsBits, ChannelType, AttachmentBuilder,
} = require('discord.js');
const { DateTime } = require('luxon');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { channels, entries } = require('../database/repositories/farm');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('farm');

/**
 * Farm: cada membro ganha um canal privado ("ticket de farm") onde registra o que farmou,
 * com print. A equipe aprova e o contador soma a meta do período (dia, semana ou mês).
 */

const PERIOD_LABEL = { daily: 'hoje', weekly: 'nesta semana', monthly: 'neste mês' };
const MEMBER_PERMS = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];
const STAFF_PERMS = [...MEMBER_PERMS, PermissionFlagsBits.ManageMessages];
const MAX_PROOF = 10 * 1024 * 1024;
const ephemeral = (embed, components = []) => ({ embeds: [embed], components, flags: MessageFlags.Ephemeral });

// ───────────────────────────── Período ─────────────────────────────

/** Início e fim do período atual (ou de `offset` períodos atrás), no fuso do servidor. */
function period(guildId, offset = 0, cfg = settings.get(guildId, 'farm')) {
  const tz = settings.get(guildId, 'general').timezone || 'America/Sao_Paulo';
  let start = DateTime.now().setZone(tz).startOf('day');
  let unit = 'days';
  if (cfg.period === 'weekly') {
    const back = (start.weekday - cfg.resetDay + 7) % 7;
    start = start.minus({ days: back });
    unit = 'weeks';
  } else if (cfg.period === 'monthly') {
    start = start.startOf('month');
    unit = 'months';
  }
  start = start.minus({ [unit]: offset });
  const end = start.plus({ [unit]: 1 });
  return { start: start.toMillis(), end: end.toMillis(), label: cfg.period };
}

const itemOf = (cfg, name) => cfg.items.find((i) => i.name.toLowerCase() === String(name).toLowerCase());
const itemLabel = (cfg, name) => { const it = itemOf(cfg, name); return `${it?.emoji ? `${it.emoji} ` : ''}${it?.name || name}`; };

function bar(value, goal) {
  if (!goal) return '';
  const pct = Math.min(1, value / goal);
  const filled = Math.round(pct * 10);
  return `${'🟩'.repeat(filled)}${'⬛'.repeat(10 - filled)} ${Math.floor((value / goal) * 100)}%`;
}

// ───────────────────────────── Painel ─────────────────────────────

function problems(guild, cfg = settings.get(guild.id, 'farm')) {
  const out = [];
  if (!cfg.items.length) out.push('Cadastre pelo menos um item de farm.');
  const me = guild.members.me;
  if (!me?.permissions.has(PermissionFlagsBits.ManageChannels)) out.push('O bot precisa da permissão "Gerenciar canais" para criar os canais de farm.');
  if (cfg.category && guild.channels.cache.get(cfg.category)?.type !== ChannelType.GuildCategory) out.push('A categoria dos canais de farm não existe mais. Escolha outra.');
  if (cfg.requireApproval && !cfg.staffRoles.length) out.push('Escolha o cargo da equipe que aprova os farms (ou desligue a aprovação).');
  return out;
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'farm');
  if (!cfg.panelChannel) throw new Error('Escolha o canal onde a mensagem do farm vai ficar.');
  const list = problems(guild, cfg);
  if (list.length) throw new Error(list.join(' '));
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal do farm inválido ou inacessível.');
  const btn = new ButtonBuilder().setCustomId('fa:open').setLabel(cfg.buttonLabel).setStyle(ButtonStyle.Success);
  if (cfg.buttonEmoji) { try { btn.setEmoji(cfg.buttonEmoji); } catch { /* emoji inválido */ } }
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [new ActionRowBuilder().addComponents(btn)] });
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'farm', { panelMessageId: msg.id });
  return msg;
}

// ───────────────────────────── Canal de farm ─────────────────────────────

function channelName(cfg, member) {
  const name = member.displayName || member.user.username;
  return cfg.channelName.replace(/\{(nome|name)\}/gi, name).replace(/\{user\}/gi, member.user.username).replace(/\{id\}/gi, member.id)
    .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'farm';
}

function statusView(guild, userId, cfg = settings.get(guild.id, 'farm')) {
  const p = period(guild.id, 0, cfg);
  const totals = entries.userTotals(guild.id, userId, p.start, p.end);
  const lines = cfg.items.map((it) => {
    const t = totals[it.name] || { approved: 0, pending: 0 };
    const done = it.goal && t.approved >= it.goal;
    return `${it.emoji ? `${it.emoji} ` : ''}**${it.name}**: ${t.approved.toLocaleString('pt-BR')}${it.goal ? ` / ${it.goal.toLocaleString('pt-BR')}` : ''}${done ? ' ✅' : ''}`
      + `${t.pending ? ` *(+${t.pending.toLocaleString('pt-BR')} aguardando)*` : ''}${it.goal ? `\n${bar(t.approved, it.goal)}` : ''}`;
  });
  const embed = new EmbedBuilder().setColor(0x22c55e).setTitle('🌾 Seu farm')
    .setDescription(`<@${userId}>, aqui você registra o que farmou ${PERIOD_LABEL[cfg.period]}.\n\n${lines.join('\n\n')}`.slice(0, 4096))
    .addFields({ name: 'Período', value: `Zera <t:${Math.floor(p.end / 1000)}:R> (<t:${Math.floor(p.end / 1000)}:f>)` })
    .setFooter({ text: cfg.requireApproval ? 'A equipe confere cada registro antes de somar.' : 'Os registros somam na hora.' });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('fa:reg').setLabel('Registrar farm').setEmoji('➕').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('fa:refresh').setLabel('Atualizar').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [embed], components: [row] };
}

/** Atualiza a mensagem de progresso fixada no canal de farm do membro. */
async function refreshStatus(guild, userId) {
  const link = channels.get(guild.id, userId);
  if (!link) return;
  const channel = guild.channels.cache.get(link.channel_id);
  if (!channel?.isTextBased()) return;
  const view = statusView(guild, userId);
  const msg = link.status_message_id ? await channel.messages.fetch(link.status_message_id).catch(() => null) : null;
  if (msg) { await msg.edit(view).catch(() => null); return; }
  const sent = await channel.send(view).catch(() => null);
  if (!sent) return;
  channels.setStatusMessage(guild.id, userId, sent.id);
  await sent.pin().catch(() => null);
}

async function ensureChannel(guild, member) {
  const cfg = settings.get(guild.id, 'farm');
  const link = channels.get(guild.id, member.id);
  const existing = link && guild.channels.cache.get(link.channel_id);
  if (existing) return { channel: existing, created: false };
  const me = guild.members.me;
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: me.id, allow: [...STAFF_PERMS, PermissionFlagsBits.ManageChannels] },
    { id: member.id, allow: MEMBER_PERMS },
    ...cfg.staffRoles.filter((r) => guild.roles.cache.has(r)).map((r) => ({ id: r, allow: STAFF_PERMS })),
  ];
  const parent = cfg.category && guild.channels.cache.get(cfg.category)?.type === ChannelType.GuildCategory ? cfg.category : null;
  const channel = await guild.channels.create({
    name: channelName(cfg, member), type: ChannelType.GuildText, parent, permissionOverwrites: overwrites,
    topic: `Farm de ${member.user.username} (${member.id})`, reason: `Canal de farm de ${member.user.username}`,
  });
  channels.set(guild.id, member.id, channel.id);
  await refreshStatus(guild, member.id);
  return { channel, created: true };
}

async function handleOpen(interaction) {
  const { guild, member } = interaction;
  if (!settings.isEnabled(guild.id, 'farm')) return interaction.reply(ephemeral(quick.error('O farm está desligado no momento.')));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const { channel, created } = await ensureChannel(guild, member);
    return interaction.editReply({ embeds: [quick.success(created ? `Seu canal de farm foi criado: ${channel}` : `Seu canal de farm é ${channel}`)] });
  } catch (err) {
    logger.warn(`Falha ao criar canal de farm: ${err.message}`);
    return interaction.editReply({ embeds: [quick.error('Não consegui criar o seu canal de farm. Avise a equipe (o bot precisa de "Gerenciar canais").')] });
  }
}

const isStaff = (member, cfg) => hasAnyRole(member, cfg.staffRoles, PermissionFlagsBits.ManageGuild);

/** Dono do canal de farm onde o botão foi clicado (a equipe também pode registrar por ele). */
function ownerOf(interaction, cfg) {
  const link = channels.byChannel(interaction.channelId);
  if (!link || link.guild_id !== interaction.guildId) return { error: 'Este não é um canal de farm.' };
  if (link.user_id !== interaction.user.id && !isStaff(interaction.member, cfg)) return { error: 'Só o dono deste canal pode registrar farm aqui.' };
  return { userId: link.user_id };
}

async function handleRefresh(interaction) {
  const cfg = settings.get(interaction.guildId, 'farm');
  const o = ownerOf(interaction, cfg);
  if (o.error) return interaction.reply(ephemeral(quick.error(o.error)));
  return interaction.update(statusView(interaction.guild, o.userId, cfg));
}

async function handleRegister(interaction) {
  const { guildId } = interaction;
  if (!settings.isEnabled(guildId, 'farm')) return interaction.reply(ephemeral(quick.error('O farm está desligado no momento.')));
  const cfg = settings.get(guildId, 'farm');
  const o = ownerOf(interaction, cfg);
  if (o.error) return interaction.reply(ephemeral(quick.error(o.error)));
  const labels = [];
  if (cfg.items.length > 1) {
    labels.push(new LabelBuilder().setLabel('O que você farmou?').setStringSelectMenuComponent(
      new StringSelectMenuBuilder().setCustomId('farm_item').setMinValues(1).setMaxValues(1).setRequired(true).setPlaceholder('Escolha o item')
        .addOptions(cfg.items.map((it, i) => {
          const opt = { label: it.name.slice(0, 100), value: String(i), description: it.goal ? `Meta: ${it.goal.toLocaleString('pt-BR')}` : undefined };
          if (it.emoji && /^\p{Extended_Pictographic}/u.test(it.emoji)) opt.emoji = it.emoji;
          return opt;
        })),
    ));
  }
  labels.push(new LabelBuilder().setLabel(cfg.items.length > 1 ? 'Quantidade' : `Quantidade de ${cfg.items[0].name}`.slice(0, 45)).setTextInputComponent(
    new TextInputBuilder().setCustomId('farm_qty').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(9).setPlaceholder('Ex.: 150'),
  ));
  labels.push(new LabelBuilder().setLabel('Print do farm').setDescription('Mande a print do baú ou do inventário.').setFileUploadComponent(
    new FileUploadBuilder().setCustomId('farm_proof').setMinValues(0).setMaxValues(1).setRequired(false),
  ));
  labels.push(new LabelBuilder().setLabel('Observação (opcional)').setTextInputComponent(
    new TextInputBuilder().setCustomId('farm_note').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200),
  ));
  const modal = new ModalBuilder().setCustomId(`fa:submit:${o.userId}`).setTitle('Registrar farm').addLabelComponents(labels);
  return interaction.showModal(modal);
}

function entryEmbed(guild, e, cfg = settings.get(guild.id, 'farm')) {
  const color = { pending: 0xf59e0b, approved: 0x22c55e, rejected: 0xef4444 }[e.status];
  const label = { pending: '⏳ Aguardando a equipe', approved: '✅ Aprovado', rejected: '❌ Recusado' }[e.status];
  const embed = new EmbedBuilder().setColor(color).setTitle(`Farm #${e.id}`)
    .setDescription(`<@${e.user_id}> registrou **${e.quantity.toLocaleString('pt-BR')}x ${itemLabel(cfg, e.item)}**${e.note ? `\n> ${e.note}` : ''}`)
    .addFields({ name: 'Situação', value: `${label}${e.reviewer_tag ? ` por ${e.reviewer_id ? `<@${e.reviewer_id}>` : e.reviewer_tag}` : ''}` })
    .setTimestamp(new Date(e.created_at));
  return embed;
}

const decideRow = (id) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`fa:ok:${id}`).setLabel('Aprovar').setEmoji('✅').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId(`fa:no:${id}`).setLabel('Recusar').setEmoji('✖️').setStyle(ButtonStyle.Danger),
);

async function handleSubmit(interaction, userId) {
  const { guild } = interaction;
  const cfg = settings.get(guild.id, 'farm');
  const o = ownerOf(interaction, cfg);
  if (o.error || o.userId !== userId) return interaction.reply(ephemeral(quick.error(o.error || 'Canal de farm inválido.')));
  const field = (id) => { try { return interaction.fields.getTextInputValue(id) || ''; } catch { return ''; } };
  let index = 0;
  if (cfg.items.length > 1) { try { index = Number(interaction.fields.getStringSelectValues('farm_item')?.[0]); } catch { index = NaN; } }
  const item = cfg.items[index];
  if (!item) return interaction.reply(ephemeral(quick.error('Item inválido. Tente de novo.')));
  const qty = Number(field('farm_qty').replace(/[.\s]/g, '').replace(',', '.'));
  if (!Number.isInteger(qty) || qty < 1 || qty > 10_000_000) return interaction.reply(ephemeral(quick.error('Quantidade inválida. Use só números inteiros, ex.: 150.')));
  let proof = null;
  try { proof = interaction.fields.getUploadedFiles('farm_proof')?.first() || null; } catch { proof = null; }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const owner = await guild.members.fetch(userId).catch(() => null);
  const status = cfg.requireApproval ? 'pending' : 'approved';
  const entry = entries.create({
    guild_id: guild.id, user_id: userId, user_tag: owner?.user.username || userId, item: item.name, quantity: qty, note: field('farm_note').trim(), status, channel_id: interaction.channelId,
  });
  if (!cfg.requireApproval) entries.decide(entry.id, 'approved', null, 'Automático');
  const files = [];
  if (proof && proof.size <= MAX_PROOF) {
    try {
      const res = await fetch(proof.url, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) files.push(new AttachmentBuilder(Buffer.from(await res.arrayBuffer()), { name: `farm-${entry.id}-${proof.name || 'print.png'}`.replace(/[^\w.-]/g, '_') }));
    } catch { /* sem a print */ }
  }
  const saved = entries.find(entry.id);
  const embed = entryEmbed(guild, saved, cfg);
  if (files[0] && /\.(png|jpe?g|gif|webp)$/i.test(files[0].name)) embed.setImage(`attachment://${files[0].name}`);
  const msg = await interaction.channel.send({
    content: cfg.requireApproval && cfg.staffRoles.length ? cfg.staffRoles.map((r) => `<@&${r}>`).join(' ') : undefined,
    embeds: [embed], files, components: cfg.requireApproval ? [decideRow(entry.id)] : [],
    allowedMentions: { roles: cfg.requireApproval ? cfg.staffRoles : [] },
  }).catch((err) => { logger.warn(`Falha ao enviar registro de farm: ${err.message}`); return null; });
  if (msg) entries.setMessage(entry.id, msg.channel.id, msg.id);
  if (cfg.logChannel && cfg.logChannel !== interaction.channelId) {
    const log = guild.channels.cache.get(cfg.logChannel);
    if (log?.isTextBased()) await log.send({ embeds: [entryEmbed(guild, saved, cfg)] }).catch(() => null);
  }
  bus.realtime(guild.id, 'farm:new', { id: entry.id });
  await refreshStatus(guild, userId);
  if (!cfg.requireApproval) await checkGoal(guild, userId, item.name, qty, cfg);
  return interaction.editReply({ embeds: [quick.success(cfg.requireApproval
    ? `Farm registrado: **${qty.toLocaleString('pt-BR')}x ${item.name}**. Agora é só aguardar a equipe conferir.${proof ? '' : '\nDica: mande a print aqui no canal para a equipe conferir.'}`
    : `Farm registrado: **${qty.toLocaleString('pt-BR')}x ${item.name}**.`)] });
}

/** Avisa no canal quando a meta do item é batida com este registro. */
async function checkGoal(guild, userId, itemName, added, cfg) {
  const item = itemOf(cfg, itemName);
  if (!item?.goal) return;
  const p = period(guild.id, 0, cfg);
  const total = entries.userTotals(guild.id, userId, p.start, p.end)[item.name]?.approved || 0;
  if (total >= item.goal && total - added < item.goal) {
    const link = channels.get(guild.id, userId);
    const channel = link && guild.channels.cache.get(link.channel_id);
    if (channel?.isTextBased()) await channel.send({ embeds: [quick.success(`🎉 <@${userId}> bateu a meta de **${item.name}** (${item.goal.toLocaleString('pt-BR')})!`)] }).catch(() => null);
  }
}

/** Aprova ou recusa um registro (botão no Discord ou painel). */
async function decide(guild, id, status, reviewer) {
  const e = entries.find(id);
  if (!e || e.guild_id !== guild.id) throw new Error('Registro de farm não encontrado.');
  if (!entries.decide(id, status, reviewer.id, reviewer.tag)) throw new Error('Este registro já foi conferido.');
  const cfg = settings.get(guild.id, 'farm');
  const saved = entries.find(id);
  if (saved.channel_id && saved.message_id) {
    const channel = guild.channels.cache.get(saved.channel_id);
    const msg = channel?.isTextBased() ? await channel.messages.fetch(saved.message_id).catch(() => null) : null;
    if (msg) {
      const embed = entryEmbed(guild, saved, cfg);
      const img = require('../utils/embedStyle').messageImage(msg);
      if (img) embed.setImage(img);
      await msg.edit({ embeds: [embed], components: [] }).catch(() => null);
    }
  }
  await refreshStatus(guild, saved.user_id);
  if (status === 'approved') await checkGoal(guild, saved.user_id, saved.item, saved.quantity, cfg);
  bus.realtime(guild.id, 'farm:updated', { id, status });
  await logs.log(guild, 'farm', {
    title: `Farm #${id} ${status === 'approved' ? 'aprovado' : 'recusado'}`, actorId: reviewer.id,
    summary: `${saved.quantity}x ${saved.item} de ${saved.user_tag} ${status === 'approved' ? 'aprovado' : 'recusado'} por ${reviewer.tag}.`, data: { entryId: id },
  }).catch(() => null);
  return saved;
}

async function handleDecide(interaction, id, ok) {
  const cfg = settings.get(interaction.guildId, 'farm');
  if (!isStaff(interaction.member, cfg)) return interaction.reply(ephemeral(quick.error('Só a equipe do farm pode aprovar ou recusar.')));
  await interaction.deferUpdate();
  try {
    await decide(interaction.guild, Number(id), ok ? 'approved' : 'rejected', { id: interaction.user.id, tag: interaction.user.username });
  } catch (err) {
    return interaction.followUp(ephemeral(quick.error(err.message)));
  }
  return null;
}

// ───────────────────────────── Ranking ─────────────────────────────

/** Ranking do período: por membro, quanto farmou de cada item e quantas metas bateu. */
function ranking(guildId, offset = 0) {
  const cfg = settings.get(guildId, 'farm');
  const p = period(guildId, offset, cfg);
  const byUser = new Map();
  for (const r of entries.totals(guildId, p.start, p.end)) {
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, { user_id: r.user_id, user_tag: r.user_tag, items: {}, total: 0, goalsMet: 0 });
    const u = byUser.get(r.user_id);
    u.items[r.item] = r.quantity;
    u.total += r.quantity;
  }
  const goals = cfg.items.filter((i) => i.goal);
  for (const u of byUser.values()) u.goalsMet = goals.filter((g) => (u.items[g.name] || 0) >= g.goal).length;
  const rows = [...byUser.values()].sort((a, b) => b.goalsMet - a.goalsMet || b.total - a.total);
  return { period: p, items: cfg.items, goals: goals.length, rows };
}

/** Na virada do período, manda o resumo do período que acabou no canal de registros. */
async function sweep(guild) {
  if (!settings.isEnabled(guild.id, 'farm')) return;
  const cfg = settings.get(guild.id, 'farm');
  const current = period(guild.id, 0, cfg).start;
  if (cfg.lastPeriodStart === current) return;
  const first = cfg.lastPeriodStart === null || cfg.lastPeriodStart === undefined;
  settings.patchInternal(guild.id, 'farm', { lastPeriodStart: current });
  if (first || !cfg.logChannel) return;
  const r = ranking(guild.id, 1);
  const channel = guild.channels.cache.get(cfg.logChannel);
  if (!channel?.isTextBased()) return;
  const lines = r.rows.slice(0, 20).map((u, i) => `**${i + 1}.** <@${u.user_id}>: ${cfg.items.map((it) => `${it.emoji || ''}${(u.items[it.name] || 0).toLocaleString('pt-BR')}`).join(' • ')}${r.goals ? ` (${u.goalsMet}/${r.goals} metas)` : ''}`);
  const missing = r.goals ? r.rows.filter((u) => u.goalsMet < r.goals).length : 0;
  await channel.send({ embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle('📊 Resumo do farm')
    .setDescription(`Período de <t:${Math.floor(r.period.start / 1000)}:d> a <t:${Math.floor((r.period.end - 1) / 1000)}:d>\n\n${lines.join('\n') || 'Ninguém registrou farm neste período.'}`.slice(0, 4096))
    .setFooter({ text: r.goals ? `${missing} membro(s) com registro não bateram todas as metas.` : 'Contador zerado para o novo período.' })] }).catch(() => null);
  // Atualiza o progresso nos canais (zerou).
  for (const u of r.rows) await refreshStatus(guild, u.user_id).catch(() => null);
}

module.exports = {
  period, problems, publishPanel, ensureChannel, refreshStatus, statusView, decide, ranking, sweep,
  handleOpen, handleRefresh, handleRegister, handleSubmit, handleDecide,
};
