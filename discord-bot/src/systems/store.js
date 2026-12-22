'use strict';

/**
 * Loja (compra por ticket): o cliente escolhe o produto, o bot abre um canal de compra com as instruções
 * de pagamento (Pix), o cliente envia o comprovante e a equipe confirma. Confirmado, o bot dá os cargos do
 * produto, manda a entrega na DM e conta o faturamento da loja. Separado das vendas da facção.
 */
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder,
  FileUploadBuilder, EmbedBuilder, MessageFlags, AttachmentBuilder, PermissionFlagsBits,
} = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const repo = require('../database/repositories/store');
const ticketRepo = require('../database/repositories/tickets');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const logger = require('../utils/logger')('loja');
const mp = require('../services/mercadoPago');

const autoPix = (guildId, cfg) => !!cfg.pixAuto && mp.status(guildId).configured;

const tickets = () => require('./tickets');
const eph = (embed, components = []) => ({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
const money = (cfg, n) => `${cfg.currency} ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const STATUS = { pending: '🟡 Aguardando pagamento', paid: '🟢 Pago', delivered: '📦 Entregue', cancelled: '⚫ Cancelado' };
const COLOR = { pending: 0xf59e0b, paid: 0x22c55e, delivered: 0x16a34a, cancelled: 0x6b7280 };

/** Acha o produto pelo valor do menu: o nome (menus novos) ou a posição (menus antigos). */
function productIndex(cfg, value) {
  const v = String(value ?? '');
  if (v.startsWith('n:')) {
    const name = v.slice(2).toLowerCase();
    return cfg.products.findIndex((p) => p.name.toLowerCase().slice(0, 98) === name);
  }
  return /^\d+$/.test(v) && cfg.products[Number(v)] ? Number(v) : -1;
}
const available = (cfg) => cfg.products.map((p, i) => ({ ...p, index: i })).filter((p) => p.enabled && (p.stock === null || p.stock > 0));

function problems(guild, cfg = settings.get(guild.id, 'store')) {
  const out = [];
  if (!cfg.products.some((p) => p.enabled)) out.push('Cadastre pelo menos um produto (e deixe ligado).');
  if (!cfg.panelChannel) out.push('Escolha o canal da loja.');
  if (!cfg.staffRoles.length) out.push('Escolha a equipe da loja (quem confirma os pagamentos).');
  if (cfg.pixAuto && !mp.status(guild.id).configured) out.push('O Pix automático está ligado, mas falta colocar a chave do Mercado Pago.');
  if (!cfg.pixAuto && !cfg.pixKey) out.push('Coloque a sua chave Pix (o cliente precisa dela para pagar).');
  return out;
}

// ───────────────────────────── Vitrine ─────────────────────────────

function panelPayload(guild, cfg = settings.get(guild.id, 'store')) {
  const list = available(cfg).slice(0, 25);
  const components = [];
  if (list.length) {
    components.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('lj:pick').setPlaceholder('🛒 Escolha um produto para comprar')
      .addOptions(list.map((p) => {
        const o = { label: `${p.name} • ${money(cfg, p.price)}`.slice(0, 100), value: `n:${p.name.toLowerCase().slice(0, 98)}`, description: (p.description || (p.stock !== null ? `${p.stock} em estoque` : 'Clique para comprar')).slice(0, 100) };
        if (p.emoji && /^\p{Extended_Pictographic}/u.test(p.emoji)) o.emoji = p.emoji;
        return o;
      }))));
  }
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components });
  if (!list.length) payload.embeds = [...(payload.embeds || []), quick.warning('Nenhum produto disponível no momento.')].slice(0, 10);
  return payload;
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'store');
  if (!cfg.panelChannel) throw new Error('Escolha o canal da loja.');
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal da loja inválido ou inacessível.');
  const payload = panelPayload(guild, cfg);
  if (cfg.panelMessageId) {
    const old = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (old) return old.edit(payload);
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'store', { panelMessageId: msg.id });
  return msg;
}

async function refreshPanel(guild) {
  const cfg = settings.get(guild.id, 'store');
  if (!cfg.panelChannel || !cfg.panelMessageId) return;
  const channel = guild.channels.cache.get(cfg.panelChannel);
  const msg = channel?.isTextBased() ? await channel.messages.fetch(cfg.panelMessageId).catch(() => null) : null;
  if (msg) await msg.edit(panelPayload(guild, cfg)).catch(() => null);
}

// ───────────────────────────── Compra ─────────────────────────────

function off(interaction) {
  if (settings.isEnabled(interaction.guildId, 'store')) return null;
  return interaction.reply(eph(quick.error('A loja está fechada no momento.')));
}

async function handlePick(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'store');
  const idx = productIndex(cfg, interaction.values[0]);
  const p = idx >= 0 ? cfg.products[idx] : null;
  // Volta o menu da vitrine ao normal (a escolha não fica marcada).
  interaction.message.edit(panelPayload(interaction.guild, cfg)).catch(() => null);
  if (!p) return interaction.reply(eph(quick.error('A vitrine estava desatualizada e já foi atualizada. Escolha o produto de novo.')));
  if (!p.enabled) return interaction.reply(eph(quick.error('Este produto está pausado no momento.')));
  if (p.stock !== null && p.stock < 1) return interaction.reply(eph(quick.error('Produto esgotado.')));
  const auto = autoPix(interaction.guildId, cfg);
  if (p.maxQuantity > 1 || auto) {
    const max = p.stock === null ? p.maxQuantity : Math.min(p.maxQuantity, p.stock);
    const fields = [];
    if (p.maxQuantity > 1) {
      fields.push(new LabelBuilder().setLabel('Quantidade').setDescription(`De 1 a ${max}. Preço: ${money(cfg, p.price)} cada.`.slice(0, 100))
        .setTextInputComponent(new TextInputBuilder().setCustomId('qty').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(4).setValue('1')));
    }
    // O Mercado Pago pede um e-mail de quem paga (o comprovante chega nele).
    if (auto) {
      fields.push(new LabelBuilder().setLabel('Seu e-mail').setDescription('O Mercado Pago manda o comprovante do Pix para ele.')
        .setTextInputComponent(new TextInputBuilder().setCustomId('email').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(120).setPlaceholder('voce@gmail.com')));
    }
    return interaction.showModal(new ModalBuilder().setCustomId(`lj:qty:${idx}`).setTitle(p.name.slice(0, 45)).addLabelComponents(...fields));
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  return openOrder(interaction, idx, 1);
}

async function handleQtySubmit(interaction, idx) {
  if (off(interaction)) return null;
  const field = (id) => { try { return String(interaction.fields.getTextInputValue(id) || '').trim(); } catch { return null; } };
  const rawQty = field('qty');
  const qty = rawQty === null ? 1 : Number(rawQty);
  if (!Number.isInteger(qty) || qty < 1) return interaction.reply(eph(quick.error('Quantidade inválida.')));
  const email = field('email');
  if (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return interaction.reply(eph(quick.error('E-mail inválido. Confira e tente de novo.')));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  return openOrder(interaction, Number(idx), qty, email);
}

const opening = new Set();

async function openOrder(interaction, idx, qty, email = null) {
  const guild = interaction.guild;
  const cfg = settings.get(guild.id, 'store');
  const p = cfg.products[idx];
  if (!p) return interaction.editReply({ embeds: [quick.error('Este produto foi removido da loja. Escolha outro na vitrine.')] });
  if (!p.enabled) return interaction.editReply({ embeds: [quick.error('Este produto está pausado no momento.')] });
  if (qty > p.maxQuantity) return interaction.editReply({ embeds: [quick.error(`O máximo por pedido é ${p.maxQuantity}.`)] });
  if (p.stock !== null && qty > p.stock) return interaction.editReply({ embeds: [quick.error(`Só temos ${p.stock} em estoque.`)] });
  if (repo.openCount(guild.id, interaction.user.id) >= cfg.maxOpenPerUser) {
    return interaction.editReply({ embeds: [quick.warning('Você já tem um pedido aberto. Termine ou cancele ele antes de abrir outro.')] });
  }
  const key = `${guild.id}:${interaction.user.id}`;
  if (opening.has(key)) return interaction.editReply({ embeds: [quick.warning('Seu pedido já está sendo criado, aguarde.')] });
  opening.add(key);
  try {
    const order = repo.create({ guild_id: guild.id, user_id: interaction.user.id, user_tag: interaction.user.username, product: p.name, quantity: qty, unit_price: p.price, total: Math.round(p.price * qty * 100) / 100 });
    const category = {
      id: null, panel_id: null, name: 'Loja', naming: cfg.channelName.replace(/\{product\}/g, p.name),
      support_roles: cfg.staffRoles, parent_id: cfg.category,
      welcome: { content: '', embeds: [], buttons: [] },
    };
    let created;
    try {
      created = await tickets().createTicket(guild, interaction.member, category, [], {
        kind: 'store',
        extraEmbeds: [payEmbed(cfg, order, p)],
        memberButtons: [new ButtonBuilder().setCustomId('lj:proof').setLabel('Enviar comprovante').setEmoji('📎').setStyle(ButtonStyle.Success)],
      });
    } catch (err) {
      repo.remove(order.id);
      throw err;
    }
    repo.setTicket(order.id, created.ticket.id, created.channel.id);
    const msg = await created.channel.send(orderPayload(cfg, repo.find(order.id))).catch(() => null);
    if (msg) repo.setMessage(order.id, msg.id);
    if (autoPix(guild.id, cfg) && email) await sendPix(guild, order.id, email);
    bus.realtime(guild.id, 'store:updated', { id: order.id });
    await sendLog(guild, cfg, `🛒 Novo pedido #${order.id}`, `<@${order.user_id}> abriu um pedido: **${qty}x ${p.name}** (${money(cfg, order.total)}) em <#${created.channel.id}>.`, COLOR.pending);
    return interaction.editReply({ embeds: [quick.success(`Pedido aberto! Vá para <#${created.channel.id}> para pagar.`)] });
  } catch (err) {
    logger.error('Erro ao abrir pedido', err);
    return interaction.editReply({ embeds: [quick.error(`Não consegui abrir o pedido: ${err.message}`)] });
  } finally {
    opening.delete(key);
  }
}

function payEmbed(cfg, order, product) {
  const e = new EmbedBuilder().setColor(0x22c55e).setTitle(`🛒 Seu pedido #${order.id}`)
    .setDescription(`${product?.emoji || '📦'} **${order.quantity}x ${order.product}**\nTotal: **${money(cfg, order.total)}**`);
  if (cfg.pixAuto && mp.status(order.guild_id).configured) {
    return e.addFields({ name: '💠 Pagamento', value: 'O Pix com QR Code e o código copia e cola está logo abaixo. **Pagou, confirmou:** o bot reconhece sozinho em segundos.' })
      .setFooter({ text: 'Problema com o Pix? Use "Enviar comprovante" e a equipe confere.' });
  }
  if (cfg.pixKey) e.addFields({ name: '💠 Chave Pix', value: `\`\`\`${cfg.pixKey}\`\`\`${cfg.pixName ? `Em nome de: **${cfg.pixName}**` : ''}` });
  if (cfg.instructions) e.addFields({ name: 'Como pagar', value: cfg.instructions.slice(0, 1024) });
  return e.setFooter({ text: 'Depois de pagar, clique em "Enviar comprovante".' });
}

function orderPayload(cfg, o) {
  const e = new EmbedBuilder().setColor(COLOR[o.status]).setTitle(`Pedido #${o.id}`)
    .addFields(
      { name: 'Cliente', value: `<@${o.user_id}>`, inline: true },
      { name: 'Produto', value: `${o.quantity}x ${o.product}`, inline: true },
      { name: 'Total', value: money(cfg, o.total), inline: true },
      { name: 'Situação', value: STATUS[o.status], inline: true },
      { name: 'Comprovante', value: o.proof_url ? '✅ Enviado' : '— ainda não', inline: true },
    ).setTimestamp(new Date(o.created_at));
  if (o.handled_tag && o.status !== 'pending') e.setFooter({ text: `${STATUS[o.status].slice(2).trim()} por ${o.handled_tag}` });
  const done = o.status === 'delivered' || o.status === 'cancelled';
  const components = done ? [] : [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`lj:paid:${o.id}`).setLabel('Confirmar pagamento').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(o.status !== 'pending'),
    new ButtonBuilder().setCustomId(`lj:deliver:${o.id}`).setLabel('Marcar entregue').setEmoji('📦').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`lj:cancel:${o.id}`).setLabel('Cancelar pedido').setEmoji('✖️').setStyle(ButtonStyle.Secondary),
  )];
  return { embeds: [e], components, allowedMentions: { parse: [] } };
}

async function refreshOrder(guild, id) {
  const o = repo.find(id);
  if (!o?.channel_id || !o.message_id) return;
  const channel = guild.channels.cache.get(o.channel_id);
  const msg = channel?.isTextBased() ? await channel.messages.fetch(o.message_id).catch(() => null) : null;
  if (msg) await msg.edit(orderPayload(settings.get(guild.id, 'store'), o)).catch(() => null);
}

async function sendLog(guild, cfg, title, text, color) {
  if (!cfg.logChannel) return;
  const channel = guild.channels.cache.get(cfg.logChannel);
  if (channel?.isTextBased()) await channel.send({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(text).setTimestamp(new Date())], allowedMentions: { parse: [] } }).catch(() => null);
}

// ───────────────────────────── Comprovante ─────────────────────────────

async function handleProof(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  const order = ticket ? repo.findByTicket(ticket.id) : null;
  if (!order) return interaction.reply(eph(quick.error('Pedido não encontrado neste canal.')));
  if (interaction.user.id !== order.user_id) return interaction.reply(eph(quick.error('Só quem fez o pedido envia o comprovante.')));
  if (order.status !== 'pending') return interaction.reply(eph(quick.info(`Este pedido já está: ${STATUS[order.status]}.`)));
  return interaction.showModal(new ModalBuilder().setCustomId('lj:proofform').setTitle(`Comprovante do pedido #${order.id}`).addLabelComponents(
    new LabelBuilder().setLabel('Comprovante do Pix').setDescription('Print ou PDF do comprovante.')
      .setFileUploadComponent(new FileUploadBuilder().setCustomId('proof').setMinValues(1).setMaxValues(1).setRequired(true)),
    new LabelBuilder().setLabel('Observação (opcional)')
      .setTextInputComponent(new TextInputBuilder().setCustomId('note').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200)),
  ));
}

async function handleProofSubmit(interaction) {
  const ticket = tickets().ticketFromInteraction(interaction);
  const order = ticket ? repo.findByTicket(ticket.id) : null;
  if (!order || interaction.user.id !== order.user_id) return interaction.reply(eph(quick.error('Pedido não encontrado.')));
  let file = null;
  try { file = interaction.fields.getUploadedFiles('proof')?.first() || null; } catch { file = null; }
  if (!file) return interaction.reply(eph(quick.error('Anexe o comprovante.')));
  let note = '';
  try { note = interaction.fields.getTextInputValue('note')?.trim() || ''; } catch { note = ''; }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const files = [];
  try {
    const res = await fetch(file.url, { signal: AbortSignal.timeout(20_000) });
    if (res.ok) files.push(new AttachmentBuilder(Buffer.from(await res.arrayBuffer()), { name: `comprovante-${order.id}-${file.name || 'pix.png'}`.replace(/[^\w.-]/g, '_') }));
  } catch { /* fica só o link */ }
  const cfg = settings.get(interaction.guildId, 'store');
  const roles = cfg.staffRoles.filter((r) => interaction.guild.roles.cache.has(r));
  const users = ticket.claimed_by ? [ticket.claimed_by] : [];
  const msg = await interaction.channel.send({
    content: [...users.map((u) => `<@${u}>`), ...roles.map((r) => `<@&${r}>`)].join(' ') || undefined,
    embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle(`📎 Comprovante do pedido #${order.id}`).setDescription(`<@${order.user_id}> enviou o comprovante de **${money(cfg, order.total)}**.${note ? `\n> ${note}` : ''}\nEquipe: confira e clique em **Confirmar pagamento**.`)
      .setImage(files.length && /\.(png|jpe?g|gif|webp)$/i.test(files[0].name) ? `attachment://${files[0].name}` : null)],
    files,
    allowedMentions: { users, roles },
  }).catch(() => null);
  const url = msg?.attachments?.first()?.url || file.url;
  repo.setProof(order.id, url, note);
  await refreshOrder(interaction.guild, order.id);
  bus.realtime(interaction.guildId, 'store:updated', { id: order.id });
  return interaction.editReply({ embeds: [quick.success('Comprovante enviado! Agora é só aguardar a equipe confirmar.')] });
}

// ───────────────────────────── Equipe ─────────────────────────────

/** Confirma, entrega ou cancela. Usado pelos botões e pelo painel. */
// ───────────────────────────── Pix automático (Mercado Pago) ─────────────────────────────

const PIX_ACTOR = { id: 'mercadopago', tag: 'Pix automático' };

/** Gera a cobrança Pix do pedido e manda o QR Code no canal de compra. */
async function sendPix(guild, orderId, email) {
  const cfg = settings.get(guild.id, 'store');
  const o = repo.find(orderId);
  if (!o || o.status !== 'pending') return null;
  const channel = o.channel_id ? guild.channels.cache.get(o.channel_id) : null;
  let pix;
  try {
    pix = await mp.createPix(guild.id, {
      amount: o.total, email: email || o.payer_email, reference: `${guild.id}:${o.id}`,
      description: `${o.quantity}x ${o.product} • ${guild.name} • pedido #${o.id}`, minutes: cfg.pixMinutes || 30,
    });
  } catch (err) {
    logger.warn(`Pedido #${o.id}: não consegui gerar o Pix automático (${err.message})`);
    if (channel?.isTextBased()) {
      require('../services/notify').isOwnerGuild(guild).then((mine) => mine && require('../services/notify').push({
        kind: 'payment', title: 'Pix automático falhou', body: `Pedido #${o.id}: ${err.message.slice(0, 300)}`, link: `/dashboard/${guild.id}/store`,
      })).catch(() => null);
      await channel.send({ embeds: [quick.warning(`Não consegui gerar o Pix automático agora.${cfg.pixKey ? ` Pague pela chave Pix \`${cfg.pixKey}\`` : ' Fale com a equipe'} e envie o comprovante pelo botão **Enviar comprovante**.\n-# Motivo: ${err.message.slice(0, 300)}`)] }).catch(() => null);
    }
    await sendLog(guild, cfg, `⚠️ Pix automático falhou • Pedido #${o.id}`, err.message, COLOR.pending);
    return null;
  }
  repo.setPix(o.id, { paymentId: pix.id, expiresAt: pix.expiresAt, email });
  if (!channel?.isTextBased()) return pix;
  const embed = new EmbedBuilder().setColor(0x32bcad).setTitle('💠 Pague com Pix')
    .setDescription([
      `Valor: **${money(cfg, o.total)}**`,
      '',
      '> 📱 Abra o app do seu banco e escolha **Pix**',
      '> 📷 Leia o **QR Code** ou use o **copia e cola** abaixo',
      '> ✅ Pagou? O bot confirma **sozinho** em alguns segundos',
      '',
      `**Copia e cola:**
\`\`\`${pix.qrCode}\`\`\``,
      `-# Vence <t:${Math.floor(pix.expiresAt / 1000)}:R>. Depois disso, gere um novo pelo botão.`,
    ].join('\n'));
  const files = [];
  if (pix.qrBase64) {
    files.push(new AttachmentBuilder(Buffer.from(pix.qrBase64, 'base64'), { name: 'pix.png' }));
    embed.setThumbnail('attachment://pix.png');
  }
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`lj:code:${o.id}`).setLabel('Copiar código').setEmoji('📋').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`lj:check:${o.id}`).setLabel('Já paguei').setEmoji('✅').setStyle(ButtonStyle.Success),
  );
  if (pix.ticketUrl) row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(pix.ticketUrl).setLabel('Abrir no Mercado Pago'));
  await channel.send({ content: `<@${o.user_id}>`, embeds: [embed], files, components: [row], allowedMentions: { users: [o.user_id] } }).catch((err) => logger.warn(`Pedido #${o.id}: não consegui mandar o Pix (${err.message})`));
  return pix;
}

/** Confere no Mercado Pago. Devolve 'approved', 'pending', 'expired' ou a situação recebida. */
async function checkPix(guild, o) {
  const st = await mp.paymentStatus(guild.id, o.mp_payment_id);
  if (st.status === 'approved') {
    repo.setMpStatus(o.id, 'approved');
    const cur = repo.find(o.id);
    if (cur.status === 'pending') await decide(guild, o.id, 'paid', PIX_ACTOR);
    return 'approved';
  }
  if (['cancelled', 'rejected', 'refunded', 'charged_back'].includes(st.status)) {
    repo.setMpStatus(o.id, st.status === 'cancelled' && Date.now() > (o.mp_expires_at || 0) ? 'expired' : st.status);
    return Date.now() > (o.mp_expires_at || 0) ? 'expired' : st.status;
  }
  return Date.now() > (o.mp_expires_at || 0) ? 'expired' : 'pending';
}

/** Roda a cada 20 s: confere os Pix pendentes e avisa quando vencem. */
async function sweepPix(findGuild) {
  for (const o of repo.pendingPix().slice(0, 40)) {
    const guild = findGuild(o.guild_id);
    if (!guild) continue;
    try {
      const r = await checkPix(guild, o);
      if (r === 'expired') await pixExpired(guild, o);
    } catch (err) {
      logger.warn(`Pedido #${o.id}: não consegui conferir o Pix (${err.message})`);
    }
  }
  for (const o of repo.expiredPix().slice(0, 40)) {
    const guild = findGuild(o.guild_id);
    if (guild) await pixExpired(guild, o);
    else repo.setMpStatus(o.id, 'expired');
  }
}

async function pixExpired(guild, o) {
  repo.setMpStatus(o.id, 'expired');
  const channel = o.channel_id ? guild.channels.cache.get(o.channel_id) : null;
  if (channel?.isTextBased()) {
    await channel.send({ embeds: [quick.warning('⏰ O Pix deste pedido venceu sem pagamento. Se ainda quiser comprar, gere um novo.')],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`lj:newpix:${o.id}`).setLabel('Gerar novo Pix').setEmoji('💠').setStyle(ButtonStyle.Primary))] }).catch(() => null);
  }
}

async function handlePixButton(interaction, action, id) {
  const o = repo.find(Number(id));
  if (!o || o.guild_id !== interaction.guildId) return interaction.reply(eph(quick.error('Pedido não encontrado.')));
  const cfg = settings.get(interaction.guildId, 'store');
  if (action === 'code') {
    if (!o.mp_payment_id) return interaction.reply(eph(quick.error('Este pedido não tem Pix automático.')));
    if (o.status !== 'pending') return interaction.reply(eph(quick.success('Este pedido já está pago.')));
    // Texto puro: no celular é só segurar e copiar.
    const msg = interaction.message?.embeds?.[0]?.description?.match(/```([^`]+)```/)?.[1];
    return interaction.reply({ content: msg || 'Abra o pedido e use o QR Code.', flags: MessageFlags.Ephemeral });
  }
  if (o.status !== 'pending') return interaction.reply(eph(quick.success(`Pagamento já confirmado! Pedido: ${STATUS[o.status]}.`)));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    if (action === 'newpix' || o.mp_status === 'expired' || !o.mp_payment_id) {
      if (interaction.user.id !== o.user_id && !cfg.staffRoles.some((r) => interaction.member.roles.cache.has(r))) return interaction.editReply({ embeds: [quick.error('Só quem fez o pedido pode gerar um novo Pix.')] });
      const pix = await sendPix(interaction.guild, o.id, o.payer_email);
      return interaction.editReply({ embeds: [pix ? quick.success('Novo Pix gerado logo abaixo.') : quick.error('Não consegui gerar o Pix agora. Tente de novo em instantes.')] });
    }
    const r = await checkPix(interaction.guild, o);
    if (r === 'approved') return interaction.editReply({ embeds: [quick.success('Pagamento confirmado! ✅')] });
    if (r === 'expired') { await pixExpired(interaction.guild, o); return interaction.editReply({ embeds: [quick.warning('Este Pix venceu. Gere um novo pelo botão.')] }); }
    return interaction.editReply({ embeds: [quick.warning('Ainda não recebi o pagamento. Depois de pagar, espere alguns segundos: o bot confirma sozinho.')] });
  } catch (err) {
    return interaction.editReply({ embeds: [quick.error(err.message)] });
  }
}

async function decide(guild, id, status, actor) {
  const cfg = settings.get(guild.id, 'store');
  const before = repo.find(Number(id));
  if (!before || before.guild_id !== guild.id) throw new Error('Pedido não encontrado.');
  if (before.status === 'cancelled') throw new Error('Este pedido já foi cancelado.');
  if (before.status === status) throw new Error(`Este pedido já está: ${STATUS[status]}.`);
  if (status === 'paid' && before.status === 'delivered') throw new Error('Este pedido já foi entregue.');
  if (!repo.setStatus(before.id, status, actor)) throw new Error('Não foi possível mudar este pedido.');
  const o = repo.find(before.id);
  const becamePaid = before.status === 'pending' && (status === 'paid' || status === 'delivered');
  const undoPaid = before.status !== 'pending' && status === 'cancelled';

  // Estoque
  const idx = cfg.products.findIndex((p) => p.name === o.product);
  if (idx >= 0 && cfg.products[idx].stock !== null && (becamePaid || undoPaid)) {
    const products = cfg.products.map((p) => ({ ...p }));
    products[idx].stock = Math.max(0, products[idx].stock + (becamePaid ? -o.quantity : o.quantity));
    settings.patchInternal(guild.id, 'store', { products });
    refreshPanel(guild).catch(() => null);
  }

  const member = await guild.members.fetch(o.user_id).catch(() => null);
  const channel = o.channel_id ? guild.channels.cache.get(o.channel_id) : null;
  if (becamePaid) {
    const product = idx >= 0 ? cfg.products[idx] : null;
    const give = [...(product?.roles || []), ...cfg.customerRoles].filter((r) => guild.roles.cache.get(r)?.editable !== false && guild.roles.cache.has(r));
    if (member && give.length) await member.roles.add(give, `Compra na loja #${o.id}`).catch((err) => logger.warn(`Pedido #${o.id}: não consegui dar os cargos (${err.message})`));
    const delivery = product?.delivery ? require('./ticketCentral').fill(product.delivery, { user: `<@${o.user_id}>`, product: o.product, quantity: o.quantity, order: o.id }) : '';
    const embed = new EmbedBuilder().setColor(0x22c55e).setTitle(`✅ Pagamento confirmado • Pedido #${o.id}`)
      .setDescription(`Obrigado pela compra de **${o.quantity}x ${o.product}** em **${guild.name}**!${delivery ? `\n\n${delivery}` : ''}`);
    const dm = member ? await member.send({ embeds: [embed] }).then(() => true).catch(() => false) : false;
    require('./botDelivery').onPaid(guild, o, product, channel).catch((err) => logger.error(`Pedido #${o.id}: entrega do bot falhou (${err.message})`));
    require('../services/notify').isOwnerGuild(guild).then((mine) => mine && require('../services/notify').push({
      kind: 'sale', title: `Venda na loja: ${o.quantity}x ${o.product}`, body: `${o.user_tag || o.user_id} pagou ${money(cfg, o.total)} (pedido #${o.id}).`,
      link: `/dashboard/${guild.id}/store`, dedupe: `sale:${o.id}`,
    })).catch(() => null);
    if (channel?.isTextBased()) {
      await channel.send({ content: `<@${o.user_id}>`, embeds: [new EmbedBuilder().setColor(0x22c55e).setDescription(`✅ Pagamento confirmado por **${actor.tag}**.${give.length ? ` Cargos entregues: ${give.map((r) => `<@&${r}>`).join(' ')}.` : ''}${delivery ? (dm ? '\nAs instruções de entrega foram enviadas na sua DM.' : `\n\n${delivery}`) : ''}`)], allowedMentions: { users: [o.user_id] } }).catch(() => null);
    }
  } else if (channel?.isTextBased()) {
    const text = status === 'delivered' ? `📦 Pedido marcado como **entregue** por **${actor.tag}**.` : `✖️ Pedido **cancelado** por **${actor.tag}**.${undoPaid ? ' (o estoque foi devolvido)' : ''}`;
    await channel.send({ embeds: [new EmbedBuilder().setColor(COLOR[status]).setDescription(text)], allowedMentions: { parse: [] } }).catch(() => null);
  }
  await refreshOrder(guild, o.id);
  await sendLog(guild, cfg, `${STATUS[status]} • Pedido #${o.id}`, `<@${o.user_id}> • **${o.quantity}x ${o.product}** • ${money(cfg, o.total)}\nPor: ${actor.tag}`, COLOR[status]);
  await logs.log(guild, 'store', { title: `Loja: pedido #${o.id} ${STATUS[status].slice(2).trim().toLowerCase()}`, actorId: /^\d+$/.test(actor.id || '') ? actor.id : null, summary: `${o.user_tag}: ${o.quantity}x ${o.product} (${money(cfg, o.total)})` }).catch(() => null);
  bus.realtime(guild.id, 'store:updated', { id: o.id });
  return o;
}

async function handleDecision(interaction, id, status) {
  const o = repo.find(Number(id));
  const ticket = o?.ticket_id ? ticketRepo.tickets.find(o.ticket_id) : null;
  const cfg = settings.get(interaction.guildId, 'store');
  const staff = ticket ? tickets().isStaff(interaction.member, ticket) : interaction.member.permissions.has(PermissionFlagsBits.ManageGuild) || cfg.staffRoles.some((r) => interaction.member.roles.cache.has(r));
  if (!staff) return interaction.reply(eph(quick.error('Só a equipe da loja pode fazer isso.')));
  await interaction.deferUpdate();
  try {
    await decide(interaction.guild, id, status, { id: interaction.user.id, tag: interaction.user.username });
  } catch (err) {
    return interaction.followUp(eph(quick.error(err.message)));
  }
  return null;
}

/** Chamado quando um ticket da loja é fechado: pedido ainda pendente vira cancelado. */
async function onTicketClosed(guild, ticket, closer) {
  const o = repo.findByTicket(ticket.id);
  if (o && o.status === 'pending') {
    repo.setStatus(o.id, 'cancelled', { id: closer?.id || null, tag: closer?.username || 'fechamento do ticket' });
    bus.realtime(guild.id, 'store:updated', { id: o.id });
  }
}

module.exports = { sendPix, checkPix, sweepPix, handlePixButton, problems, panelPayload, publishPanel, refreshPanel, handlePick, handleQtySubmit, handleProof, handleProofSubmit, handleDecision, decide, onTicketClosed, money, STATUS };
