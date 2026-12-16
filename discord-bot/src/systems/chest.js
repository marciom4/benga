'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder,
  EmbedBuilder, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const repo = require('../database/repositories/chest');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('bau');

/**
 * Baú da facção: quem tem permissão clica em "Colocar no baú" ou "Retirar do baú", escreve o produto
 * e a quantidade. O bot guarda o estoque de cada produto, o histórico de quem colocou e tirou,
 * e mantém a mensagem do baú sempre com o estoque atualizado.
 */

const fmt = (n) => Number(n).toLocaleString('pt-BR');
const ephemeral = (embed, components = []) => ({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
const TYPE = { in: '📥 Colocou', out: '📤 Retirou', adjust: '✏️ Ajuste', sale: '💰 Venda', cancel: '↩️ Venda cancelada' };

const canUse = (member, cfg) => !cfg.allowedRoles.length || hasAnyRole(member, [...cfg.allowedRoles, ...cfg.managerRoles], PermissionFlagsBits.ManageGuild);
const canWithdraw = (member, cfg) => (cfg.withdrawRoles.length ? hasAnyRole(member, [...cfg.withdrawRoles, ...cfg.managerRoles], PermissionFlagsBits.ManageGuild) : canUse(member, cfg));

function stockText(guildId, max = 40) {
  const items = repo.items(guildId);
  if (!items.length) return '*O baú está vazio.*';
  const lines = items.slice(0, max).map((i) => `• **${i.name}**: ${fmt(i.quantity)}`);
  if (items.length > max) lines.push(`*… e mais ${items.length - max} produto(s) no painel.*`);
  return lines.join('\n');
}

function panelPayload(guild, cfg = settings.get(guild.id, 'chest')) {
  const rows = [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('bau:in').setLabel('Colocar no baú').setEmoji('📥').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('bau:out').setLabel('Retirar do baú').setEmoji('📤').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('bau:hist').setLabel('Últimas movimentações').setEmoji('📋').setStyle(ButtonStyle.Secondary),
  )];
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: rows });
  if (cfg.showStock) {
    payload.embeds = [...(payload.embeds || []), new EmbedBuilder().setColor(0x22c55e).setTitle('📦 Estoque do baú')
      .setDescription(stockText(guild.id).slice(0, 4096)).setFooter({ text: 'Atualizado' }).setTimestamp(new Date())].slice(0, 10);
  }
  return payload;
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'chest');
  if (!cfg.panelChannel) throw new Error('Escolha o canal onde a mensagem do baú vai ficar.');
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal do baú inválido ou inacessível.');
  const payload = panelPayload(guild, cfg);
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'chest', { panelMessageId: msg.id });
  return msg;
}

// Atualiza a mensagem do baú no máximo a cada 3 s por servidor (várias movimentações seguidas viram uma edição só).
const pending = new Map();
function refreshPanel(guild) {
  if (pending.has(guild.id)) return;
  pending.set(guild.id, setTimeout(async () => {
    pending.delete(guild.id);
    const cfg = settings.get(guild.id, 'chest');
    if (!cfg.panelChannel || !cfg.panelMessageId || !cfg.showStock) return;
    const channel = guild.channels.cache.get(cfg.panelChannel);
    const msg = channel?.isTextBased() ? await channel.messages.fetch(cfg.panelMessageId).catch(() => null) : null;
    if (msg) await msg.edit(panelPayload(guild, cfg)).catch((err) => logger.warn(`Não consegui atualizar o baú: ${err.message}`));
  }, 3000));
  pending.get(guild.id).unref?.();
}

/** Registra uma movimentação (Discord, painel ou venda) e avisa no canal de registros. */
async function record(guild, { name, quantity, type, actor, note = null, saleId = null, set = false }) {
  const cfg = settings.get(guild.id, 'chest');
  const delta = type === 'out' || type === 'sale' ? -Math.abs(quantity) : (set ? quantity : Math.abs(quantity));
  const r = repo.move(guild.id, { name, delta, type, userId: actor.id, userTag: actor.tag, note, saleId, set, allowNegative: cfg.allowNegative || type === 'adjust' });
  if (!r.ok) return r;
  bus.realtime(guild.id, 'chest:updated', { item: r.name });
  refreshPanel(guild);
  if (cfg.logChannel) {
    const channel = guild.channels.cache.get(cfg.logChannel);
    if (channel?.isTextBased()) {
      const color = { in: 0x22c55e, out: 0xef4444, adjust: 0xf59e0b, sale: 0x3b82f6, cancel: 0x8b5cf6 }[type];
      const who = actor.id && /^\d+$/.test(actor.id) ? `<@${actor.id}>` : `**${actor.tag}**`;
      const qty = type === 'adjust' ? `ajustou **${r.name}** de ${fmt(r.before)} para ${fmt(r.balance)}` : `${TYPE[type].split(' ').slice(1).join(' ').toLowerCase()} **${fmt(Math.abs(r.move.quantity))}x ${r.name}**`;
      await channel.send({ embeds: [new EmbedBuilder().setColor(color).setDescription(`${TYPE[type].split(' ')[0]} ${who} ${qty}${note ? `\n> ${note}` : ''}`)
        .setFooter({ text: `Estoque de ${r.name}: ${fmt(r.balance)}` }).setTimestamp(new Date())], allowedMentions: { parse: [] } }).catch(() => null);
    }
  }
  return r;
}

// ───────────────────────────── Botões ─────────────────────────────

function off(interaction) {
  if (settings.isEnabled(interaction.guildId, 'chest')) return null;
  return interaction.reply(ephemeral(quick.error('O baú está desligado no momento.')));
}

async function handleIn(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'chest');
  if (!canUse(interaction.member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para mexer no baú.')));
  const known = repo.items(interaction.guildId, { includeEmpty: true }).map((i) => i.name);
  const modal = new ModalBuilder().setCustomId('bau:inform').setTitle('Colocar no baú').addLabelComponents(
    new LabelBuilder().setLabel('Produto').setDescription(known.length ? `Já no baú: ${known.slice(0, 8).join(', ')}${known.length > 8 ? '…' : ''}`.slice(0, 100) : 'Escreva o nome do produto.')
      .setTextInputComponent(new TextInputBuilder().setCustomId('bau_item').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(60).setPlaceholder('Ex.: Maconha')),
    new LabelBuilder().setLabel('Quantidade').setTextInputComponent(new TextInputBuilder().setCustomId('bau_qty').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(9).setPlaceholder('Ex.: 150')),
    new LabelBuilder().setLabel('Observação (opcional)').setTextInputComponent(new TextInputBuilder().setCustomId('bau_note').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200)),
  );
  return interaction.showModal(modal);
}

async function handleOut(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'chest');
  if (!canWithdraw(interaction.member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para retirar do baú.')));
  const items = repo.items(interaction.guildId);
  if (!items.length && !cfg.allowNegative) return interaction.reply(ephemeral(quick.warning('O baú está vazio.')));
  const labels = [];
  if (items.length && items.length <= 25) {
    labels.push(new LabelBuilder().setLabel('Produto').setStringSelectMenuComponent(new StringSelectMenuBuilder().setCustomId('bau_pick').setRequired(true).setMinValues(1).setMaxValues(1)
      .setPlaceholder('Escolha o produto').addOptions(items.map((i) => ({ label: i.name.slice(0, 100), value: i.name_key.slice(0, 100), description: `No baú: ${fmt(i.quantity)}` })))));
  } else {
    labels.push(new LabelBuilder().setLabel('Produto').setTextInputComponent(new TextInputBuilder().setCustomId('bau_item').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(60)));
  }
  labels.push(new LabelBuilder().setLabel('Quantidade').setTextInputComponent(new TextInputBuilder().setCustomId('bau_qty').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(9).setPlaceholder('Ex.: 50')));
  labels.push(new LabelBuilder().setLabel(cfg.withdrawNeedsNote ? 'Para quê? (obrigatório)' : 'Para quê? (opcional)').setTextInputComponent(
    new TextInputBuilder().setCustomId('bau_note').setStyle(TextInputStyle.Short).setRequired(!!cfg.withdrawNeedsNote).setMaxLength(200)));
  return interaction.showModal(new ModalBuilder().setCustomId('bau:outform').setTitle('Retirar do baú').addLabelComponents(labels));
}

function readForm(interaction) {
  const field = (id) => { try { return interaction.fields.getTextInputValue(id) || ''; } catch { return ''; } };
  let name = field('bau_item').trim();
  if (!name) {
    let key = '';
    try { key = interaction.fields.getStringSelectValues('bau_pick')?.[0] || ''; } catch { key = ''; }
    name = repo.items(interaction.guildId, { includeEmpty: true }).find((i) => i.name_key === key)?.name || '';
  }
  const qty = Number(field('bau_qty').replace(/[.\s]/g, ''));
  return { name: name.replace(/\s+/g, ' ').slice(0, 60), qty, note: field('bau_note').trim() || null };
}

async function handleSubmit(interaction, type) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'chest');
  const allowed = type === 'in' ? canUse(interaction.member, cfg) : canWithdraw(interaction.member, cfg);
  if (!allowed) return interaction.reply(ephemeral(quick.error('Você não tem permissão para isso.')));
  const { name, qty, note } = readForm(interaction);
  if (name.length < 2) return interaction.reply(ephemeral(quick.error('Escreva o nome do produto.')));
  if (!Number.isInteger(qty) || qty < 1 || qty > 100_000_000) return interaction.reply(ephemeral(quick.error('Quantidade inválida. Use só números inteiros, ex.: 150.')));
  const r = await record(interaction.guild, { name, quantity: qty, type, actor: { id: interaction.user.id, tag: interaction.user.username }, note });
  if (!r.ok) return interaction.reply(ephemeral(quick.error(`Não tem tudo isso no baú. Tem só **${fmt(r.balance)}x ${r.name}**.`)));
  await logs.log(interaction.guild, 'chest', {
    title: type === 'in' ? 'Item colocado no baú' : 'Item retirado do baú', actorId: interaction.user.id,
    summary: `${interaction.user.username} ${type === 'in' ? 'colocou' : 'retirou'} ${qty}x ${r.name} (estoque: ${r.balance}).`,
  }).catch(() => null);
  return interaction.reply(ephemeral(quick.success(`${type === 'in' ? '📥 Colocado' : '📤 Retirado'}: **${fmt(qty)}x ${r.name}**.\nAgora o baú tem **${fmt(r.balance)}x ${r.name}**.`)));
}

async function handleHistory(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'chest');
  if (!canUse(interaction.member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para ver o baú.')));
  const { rows } = repo.moves(interaction.guildId, { limit: 15 });
  const lines = rows.map((m) => `<t:${Math.floor(m.created_at / 1000)}:R> ${TYPE[m.type].split(' ')[0]} **${m.user_tag || '—'}** ${m.quantity > 0 ? '+' : ''}${fmt(m.quantity)} ${m.item} → ${fmt(m.balance)}`);
  return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle('📋 Últimas movimentações do baú').setDescription(lines.join('\n').slice(0, 4096) || 'Nada ainda.')], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
}

module.exports = { publishPanel, refreshPanel, record, stockText, canUse, handleIn, handleOut, handleSubmit, handleHistory, TYPE };
