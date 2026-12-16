'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder,
  EmbedBuilder, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const repo = require('../database/repositories/sales');
const chestRepo = require('../database/repositories/chest');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('vendas');

/**
 * Vendas da facção: "Registrar venda" abre uma janela com produto, quantidade, valor e comprador.
 * A venda pode sair do baú (desconta o estoque), gera comissão para quem vendeu e fica no painel
 * com faturamento, ranking de vendedores, produtos e compradores.
 */

const fmt = (n) => Number(n).toLocaleString('pt-BR');
const money = (cfg, n) => `${cfg.currency}${fmt(n)}`;
const ephemeral = (embed, components = []) => ({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
const canSell = (member, cfg) => !cfg.allowedRoles.length || hasAnyRole(member, [...cfg.allowedRoles, ...cfg.managerRoles], PermissionFlagsBits.ManageGuild);
const isManager = (member, cfg) => hasAnyRole(member, cfg.managerRoles, PermissionFlagsBits.ManageGuild);

function panelPayload(guild, cfg = settings.get(guild.id, 'sales')) {
  const btn = new ButtonBuilder().setCustomId('vd:new').setLabel(cfg.buttonLabel).setStyle(ButtonStyle.Success);
  if (cfg.buttonEmoji) { try { btn.setEmoji(cfg.buttonEmoji); } catch { /* emoji inválido */ } }
  const row = new ActionRowBuilder().addComponents(btn, new ButtonBuilder().setCustomId('vd:mine').setLabel('Minhas vendas').setEmoji('📊').setStyle(ButtonStyle.Secondary));
  return buildMessage(cfg.panel, buildContext({ guild }), { components: [row] });
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'sales');
  if (!cfg.panelChannel) throw new Error('Escolha o canal onde a mensagem de vendas vai ficar.');
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal de vendas inválido ou inacessível.');
  const payload = panelPayload(guild, cfg);
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'sales', { panelMessageId: msg.id });
  return msg;
}

function off(interaction) {
  if (settings.isEnabled(interaction.guildId, 'sales')) return null;
  return interaction.reply(ephemeral(quick.error('O registro de vendas está desligado no momento.')));
}

async function handleNew(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'sales');
  if (!canSell(interaction.member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para registrar vendas.')));
  const labels = [];
  if (cfg.products.length) {
    const options = cfg.products.map((p, i) => {
      const o = { label: p.name.slice(0, 100), value: String(i), description: p.price ? `${money(cfg, p.price)} cada` : undefined };
      if (p.emoji && /^\p{Extended_Pictographic}/u.test(p.emoji)) o.emoji = p.emoji;
      return o;
    });
    if (cfg.allowCustomProduct && options.length < 25) options.push({ label: 'Outro produto (escrever abaixo)', value: 'other' });
    labels.push(new LabelBuilder().setLabel('Produto').setStringSelectMenuComponent(new StringSelectMenuBuilder().setCustomId('vd_pick').setRequired(true).setMinValues(1).setMaxValues(1).setPlaceholder('Escolha o produto').addOptions(options)));
    if (cfg.allowCustomProduct) labels.push(new LabelBuilder().setLabel('Outro produto (só se escolheu "Outro")').setTextInputComponent(new TextInputBuilder().setCustomId('vd_item').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(60)));
  } else {
    labels.push(new LabelBuilder().setLabel('Produto').setTextInputComponent(new TextInputBuilder().setCustomId('vd_item').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(60).setPlaceholder('Ex.: Maconha')));
  }
  labels.push(new LabelBuilder().setLabel('Quantidade').setTextInputComponent(new TextInputBuilder().setCustomId('vd_qty').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(9).setPlaceholder('Ex.: 100')));
  labels.push(new LabelBuilder().setLabel(`Valor total (${cfg.currency})`).setDescription(cfg.products.some((p) => p.price) ? 'Deixe vazio para usar o preço da tabela.' : 'Quanto o comprador pagou no total.')
    .setTextInputComponent(new TextInputBuilder().setCustomId('vd_total').setStyle(TextInputStyle.Short).setRequired(!cfg.products.some((p) => p.price)).setMaxLength(13).setPlaceholder('Ex.: 25000')));
  labels.push(new LabelBuilder().setLabel('Comprador').setTextInputComponent(new TextInputBuilder().setCustomId('vd_buyer').setStyle(TextInputStyle.Short).setRequired(cfg.requireBuyer).setMaxLength(80).setPlaceholder('Ex.: Facção Azul, João (ID 1532)')));
  return interaction.showModal(new ModalBuilder().setCustomId('vd:form').setTitle('Registrar venda').addLabelComponents(labels));
}

const num = (v) => Number(String(v || '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));

function saleEmbed(cfg, s) {
  const cancelled = s.status === 'cancelled';
  const e = new EmbedBuilder().setColor(cancelled ? 0x6b7280 : 0x22c55e).setTitle(`${cancelled ? '🚫 Venda cancelada' : '💰 Venda registrada'} #${s.id}`)
    .addFields(
      { name: 'Produto', value: `${fmt(s.quantity)}x ${s.item}`, inline: true },
      { name: 'Valor', value: `${money(cfg, s.total)}${s.quantity > 1 && s.total ? `\n(${money(cfg, s.unit_price)} cada)` : ''}`, inline: true },
      { name: 'Vendedor', value: `<@${s.seller_id}>`, inline: true },
    )
    .setTimestamp(new Date(s.created_at));
  if (s.buyer) e.addFields({ name: 'Comprador', value: s.buyer.slice(0, 1024), inline: true });
  if (s.commission) e.addFields({ name: 'Comissão', value: money(cfg, s.commission), inline: true });
  if (s.from_chest) e.addFields({ name: 'Baú', value: cancelled ? 'Devolvido ao baú' : 'Saiu do baú', inline: true });
  if (s.note) e.setDescription(`> ${s.note}`);
  if (cancelled && s.cancelled_by) e.setFooter({ text: `Cancelada por ${s.cancelled_by}` });
  return e;
}

/** Registra uma venda (Discord ou painel). */
async function register(guild, { item, quantity, total, buyer, note, seller }) {
  const cfg = settings.get(guild.id, 'sales');
  const product = cfg.products.find((p) => chestRepo.keyOf(p.name) === chestRepo.keyOf(item));
  if (!Number.isFinite(total) || total <= 0) total = product?.price ? product.price * quantity : 0;
  if (!total && cfg.requireValue) throw new Error('Informe o valor total da venda.');
  total = Math.round(total);
  const fromChest = cfg.useChest && settings.isEnabled(guild.id, 'chest');
  if (fromChest && !cfg.allowWithoutStock) {
    const have = chestRepo.item(guild.id, item)?.quantity || 0;
    if (have < quantity) throw new Error(`Não tem estoque suficiente no baú: tem ${fmt(have)}x ${item}.`);
  }
  const sale = repo.create({
    guild_id: guild.id, seller_id: seller.id, seller_tag: seller.tag, buyer, item: product?.name || item, quantity,
    unit_price: quantity ? Math.round(total / quantity) : 0, total, commission: Math.round((total * cfg.commissionPercent) / 100), note, from_chest: fromChest,
  });
  if (fromChest) {
    const chest = require('./chest');
    const r = await chest.record(guild, { name: sale.item, quantity, type: 'sale', actor: seller, note: `Venda #${sale.id}${buyer ? ` para ${buyer}` : ''}`, saleId: sale.id });
    if (!r.ok) logger.warn(`Venda #${sale.id}: estoque ficou negativo no baú.`);
  }
  if (cfg.logChannel) {
    const channel = guild.channels.cache.get(cfg.logChannel);
    if (channel?.isTextBased()) {
      const msg = await channel.send({ embeds: [saleEmbed(cfg, sale)], components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`vd:cancel:${sale.id}`).setLabel('Cancelar venda').setStyle(ButtonStyle.Secondary))], allowedMentions: { parse: [] } }).catch(() => null);
      if (msg) repo.setMessage(sale.id, channel.id, msg.id);
    }
  }
  bus.realtime(guild.id, 'sales:updated', { id: sale.id });
  await logs.log(guild, 'sales', { title: `Venda #${sale.id}`, actorId: /^\d+$/.test(seller.id) ? seller.id : null, summary: `${seller.tag} vendeu ${quantity}x ${sale.item} por ${money(cfg, total)}${buyer ? ` para ${buyer}` : ''}.` }).catch(() => null);
  return repo.find(sale.id);
}

async function handleSubmit(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'sales');
  if (!canSell(interaction.member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para registrar vendas.')));
  const field = (id) => { try { return interaction.fields.getTextInputValue(id) || ''; } catch { return ''; } };
  let item = '';
  if (cfg.products.length) {
    let pick = '';
    try { pick = interaction.fields.getStringSelectValues('vd_pick')?.[0] || ''; } catch { pick = ''; }
    item = pick === 'other' ? field('vd_item').trim() : cfg.products[Number(pick)]?.name || '';
  } else item = field('vd_item').trim();
  item = item.replace(/\s+/g, ' ').slice(0, 60);
  if (item.length < 2) return interaction.reply(ephemeral(quick.error('Escolha ou escreva o produto.')));
  const quantity = Number(field('vd_qty').replace(/[.\s]/g, ''));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100_000_000) return interaction.reply(ephemeral(quick.error('Quantidade inválida. Use só números inteiros.')));
  const rawTotal = field('vd_total').trim();
  const total = rawTotal ? num(rawTotal) : NaN;
  if (rawTotal && (!Number.isFinite(total) || total < 0 || total > 1e13)) return interaction.reply(ephemeral(quick.error('Valor inválido. Use só números, ex.: 25000.')));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const sale = await register(interaction.guild, {
      item, quantity, total, buyer: field('vd_buyer').trim() || null, note: null, seller: { id: interaction.user.id, tag: interaction.user.username },
    });
    return interaction.editReply({ embeds: [quick.success(`Venda #${sale.id} registrada: **${fmt(quantity)}x ${sale.item}** por **${money(cfg, sale.total)}**.${sale.commission ? `\nSua comissão: **${money(cfg, sale.commission)}**.` : ''}`)] });
  } catch (err) {
    return interaction.editReply({ embeds: [quick.error(err.message)] });
  }
}

/** Cancela a venda e devolve ao baú o que saiu dele. */
async function cancel(guild, id, actor) {
  const s = repo.find(Number(id));
  if (!s || s.guild_id !== guild.id) throw new Error('Venda não encontrada.');
  if (!repo.cancel(s.id, actor.tag)) throw new Error('Esta venda já foi cancelada.');
  if (s.from_chest) await require('./chest').record(guild, { name: s.item, quantity: s.quantity, type: 'cancel', actor, note: `Venda #${s.id} cancelada`, saleId: s.id });
  const cfg = settings.get(guild.id, 'sales');
  const saved = repo.find(s.id);
  if (saved.channel_id && saved.message_id) {
    const channel = guild.channels.cache.get(saved.channel_id);
    const msg = channel?.isTextBased() ? await channel.messages.fetch(saved.message_id).catch(() => null) : null;
    if (msg) await msg.edit({ embeds: [saleEmbed(cfg, saved)], components: [] }).catch(() => null);
  }
  bus.realtime(guild.id, 'sales:updated', { id: s.id });
  return saved;
}

async function handleCancel(interaction, id) {
  const cfg = settings.get(interaction.guildId, 'sales');
  const s = repo.find(Number(id));
  if (!s || s.guild_id !== interaction.guildId) return interaction.reply(ephemeral(quick.error('Venda não encontrada.')));
  const own = s.seller_id === interaction.user.id && Date.now() - s.created_at < 10 * 60_000;
  if (!isManager(interaction.member, cfg) && !own) return interaction.reply(ephemeral(quick.error('Só a gerência cancela vendas (quem vendeu pode cancelar nos primeiros 10 minutos).')));
  await interaction.deferUpdate();
  try { await cancel(interaction.guild, s.id, { id: interaction.user.id, tag: interaction.user.username }); } catch (err) { return interaction.followUp(ephemeral(quick.error(err.message))); }
  return null;
}

async function handleMine(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'sales');
  const tz = settings.get(interaction.guildId, 'general').timezone || 'America/Sao_Paulo';
  const { DateTime } = require('luxon');
  const startWeek = DateTime.now().setZone(tz).startOf('week').toMillis();
  const startMonth = DateTime.now().setZone(tz).startOf('month').toMillis();
  const mine = (since) => repo.bySeller(interaction.guildId, since).find((r) => r.seller_id === interaction.user.id) || { count: 0, revenue: 0, commission: 0 };
  const w = mine(startWeek);
  const m = mine(startMonth);
  const embed = new EmbedBuilder().setColor(0x22c55e).setTitle('📊 Suas vendas').addFields(
    { name: 'Nesta semana', value: `${w.count} venda(s)\n${money(cfg, w.revenue || 0)}${cfg.commissionPercent ? `\nComissão: ${money(cfg, w.commission || 0)}` : ''}`, inline: true },
    { name: 'Neste mês', value: `${m.count} venda(s)\n${money(cfg, m.revenue || 0)}${cfg.commissionPercent ? `\nComissão: ${money(cfg, m.commission || 0)}` : ''}`, inline: true },
  );
  return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

module.exports = { publishPanel, register, cancel, saleEmbed, handleNew, handleSubmit, handleCancel, handleMine };
