'use strict';

/**
 * Entrega automática do bot DRN vendido na loja.
 *
 * Pix confirmado → formulário (nome, logo, banner, descrição) → conta da Área do Cliente
 * com os módulos do plano e a validade → venda registrada na Central DRN → convite do bot.
 * Quando o bot entra no servidor do cliente, ganha nome, foto e banner só naquele servidor.
 * O agendador avisa antes de vencer e, vencido, os recursos param naquele servidor.
 *
 * Só funciona na loja de um servidor cujo dono é dono do bot (ninguém consegue se dar um plano).
 */
const crypto = require('node:crypto');
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle,
  FileUploadBuilder, MessageFlags, PermissionFlagsBits, AuditLogEvent,
} = require('discord.js');
const { get } = require('../database');
const { BOT_PLANS } = require('../config/constants');
const logger = require('../utils/logger')('entrega');

const DAY = 86_400_000;
const REMIND_DAYS = 3;
const MAX_IMAGE = 8 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const GREEN = 0x22c55e;

const eph = (payload) => ({ ...payload, flags: MessageFlags.Ephemeral });
const say = (text, color = GREEN) => ({ embeds: [new EmbedBuilder().setColor(color).setDescription(text)] });
const fail = (text) => eph(say(`❌ ${text}`, 0xef4444));
const dateBR = (ms) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

// ───────────────────────── Banco ─────────────────────────

const db = {
  find: (id) => get().prepare('SELECT * FROM bot_deliveries WHERE id = ?').get(Number(id)),
  create(row) {
    const now = Date.now();
    const d = { ...row, created_at: now, updated_at: now };
    const keys = Object.keys(d);
    const r = get().prepare(`INSERT INTO bot_deliveries (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((k) => d[k]));
    return db.find(r.lastInsertRowid);
  },
  update(id, fields) {
    const keys = Object.keys(fields);
    if (!keys.length) return db.find(id);
    get().prepare(`UPDATE bot_deliveries SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => fields[k]), Date.now(), Number(id));
    return db.find(id);
  },
  /** Última entrega em andamento ou ativa do cliente nesse bot (para renovar em vez de criar outra). */
  current: (userId, botId) => get().prepare("SELECT * FROM bot_deliveries WHERE user_id = ? AND bot_id = ? AND status IN ('form', 'invite', 'active', 'expired') ORDER BY id DESC LIMIT 1").get(userId, String(botId)),
  waiting: (botId) => get().prepare("SELECT * FROM bot_deliveries WHERE status = 'invite' AND bot_id = ? ORDER BY id DESC").all(String(botId)),
  byGuild: (guildId) => get().prepare("SELECT * FROM bot_deliveries WHERE target_guild_id = ? AND status IN ('active', 'expired') ORDER BY id DESC LIMIT 1").get(guildId),
  dueReminders: (now) => get().prepare("SELECT * FROM bot_deliveries WHERE status = 'active' AND expires_at IS NOT NULL AND reminded_at IS NULL AND expires_at > ? AND expires_at - ? < ?").all(now, now, REMIND_DAYS * DAY),
  dueExpired: (now) => get().prepare("SELECT * FROM bot_deliveries WHERE status IN ('active', 'invite', 'form') AND expires_at IS NOT NULL AND expires_at <= ? AND expired_notified_at IS NULL").all(now),
};

// ───────────────────────── Plano do produto ─────────────────────────

/** Plano entregue pelo produto: o marcado no painel ou, se não marcado, o nome (ex.: "PLANO BASIC"). */
function planOf(product) {
  if (!product || product.botPlan === 'none') return null;
  if (product.botPlan && BOT_PLANS[product.botPlan]) return product.botPlan;
  const name = String(product.name || '').toLowerCase();
  if (/\bexclusiv/.test(name)) return 'exclusive';
  if (/\bpremium\b/.test(name)) return 'premium';
  if (/\bbasic|\bbásico|\bbasico/.test(name)) return 'basic';
  if (/\bpro\b/.test(name)) return 'pro';
  return null;
}

/**
 * A loja só entrega bots no servidor do dono do bot: o dono do servidor é dono do bot, ou um dono do
 * bot é administrador ali. Servidor de cliente (com plano) nunca entrega, para ninguém se dar um plano.
 */
async function eligible(guild) {
  try {
    if (require('../services/plans').allowedPages(guild.id)) return { ok: false, why: 'é servidor de cliente' };
    const ids = await require('../services/ownerService').ownerIds(guild.client);
    if (ids.includes(guild.ownerId)) return { ok: true };
    for (const id of ids) {
      const m = await guild.members.fetch(id).catch(() => null);
      if (m?.permissions.has(PermissionFlagsBits.Administrator)) return { ok: true };
    }
    return { ok: false, why: `nenhum dono do bot (${ids.join(', ') || 'nenhum configurado'}) é dono ou administrador deste servidor` };
  } catch (e) { return { ok: false, why: e.message }; }
}

function botInfo(guild) {
  const config = require('../config');
  const botId = require('../bot/registry').botIdOf(guild.id) || guild.client.botId || 'main';
  const appId = botId === 'main' ? config.discord.clientId : require('../database/repositories/bots').find(Number(botId))?.app_id;
  return { botId: String(botId), invite: appId ? require('../bot/manager').inviteUrl(appId) : null };
}

const formButton = (id) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`bd:form:${id}`).setStyle(ButtonStyle.Success).setEmoji('🤖').setLabel('Personalizar meu bot'),
);

async function dm(client, userId, payload) {
  const user = await client.users.fetch(userId).catch(() => null);
  return user ? user.send(payload).then(() => true).catch(() => false) : false;
}

// ───────────────────────── 1. Pagamento confirmado ─────────────────────────

/** Chamado pela loja quando um pedido é pago. Não faz nada se o produto não for um plano de bot. */
/** O produto é um plano de bot de atendimento (escolhido no produto, ou "atendimento"/"chatbot" no nome). */
function isChatbotPlan(product) {
  if (!product || product.botPlan === 'none') return false;
  if (product.botPlan === 'chatbot') return true;
  if (product.botPlan) return false;
  return /atendimento|chat\s?bot/i.test(String(product.name || ''));
}

/** Entrega do bot de atendimento: conta do cliente + bot pronto + login na DM. Comprar de novo renova. */
async function onPaidChatbot(guild, order, product, channel) {
  const can = await eligible(guild);
  if (!can.ok) { logger.warn(`Pedido #${order.id}: não entreguei o bot de atendimento porque ${can.why}.`); return false; }
  if (!get().prepare('INSERT OR IGNORE INTO bot_delivery_orders (order_id, created_at) VALUES (?, ?)').run(order.id, Date.now()).changes) return false;
  const qty = Math.max(1, order.quantity || 1);
  const days = (Number(product.botDays) > 0 ? Number(product.botDays) : 30) * qty;
  const meta = notify().meta;
  const chat = require('../services/chatbots');
  const login = `${chat.baseUrl()}/cliente`;
  const label = 'Bot de atendimento';

  // Renovação: o mesmo cliente já tem conta de atendimento → soma os dias.
  const prevId = Number(meta.get(`cbuser:${order.user_id}`)) || null;
  const prev = prevId ? accounts().find(prevId) : null;
  if (prev) {
    const base = prev.expires_at && prev.expires_at > Date.now() ? prev.expires_at : Date.now();
    const expires = base + days * DAY;
    accounts().update(prev.id, { expires_at: expires, enabled: 1 });
    registerSale(order, label, prev.display_name, 'Bot de atendimento').catch(() => null);
    const text = `🔁 **Bot de atendimento renovado!** Válido até **${dateBR(expires)}**.\nPainel: ${login} (usuário **${prev.username}**)`;
    if (channel?.isTextBased()) await channel.send({ content: `<@${order.user_id}>`, ...say(text), allowedMentions: { users: [order.user_id] } }).catch(() => null);
    await dm(guild.client, order.user_id, say(text));
    notify().push({ kind: 'sale', title: `Renovação de atendimento: ${order.user_tag || 'cliente'}`, body: `Até ${dateBR(expires)}.`, link: '/dashboard/chatbots', dedupe: `cbrenew:${order.id}` });
    logger.info(`Pedido #${order.id}: bot de atendimento de ${order.user_tag} renovado até ${dateBR(expires)}.`);
    return true;
  }

  const svc = require('../services/clientAccounts');
  const username = newUsername(order.user_tag);
  const password = newPassword();
  const expires = Date.now() + days * DAY;
  const name = `Atendimento de ${String(order.user_tag || 'cliente').slice(0, 40)}`;
  const acc = accounts().create({
    username, password_hash: await svc.hashPassword(password), display_name: name, bot_id: null,
    plan: label, expires_at: expires, modules: [], enabled: true, created_by: 'loja',
    support: 'Abra um ticket no servidor onde você comprou.',
  });
  accounts().update(acc.id, { guild_ids: ['0'] });
  require('../services/plans').invalidate();
  meta.set(`cbuser:${order.user_id}`, String(acc.id));
  const bot = chat.create({ name: name.slice(0, 60), account_id: acc.id });
  registerSale(order, label, name, 'Bot de atendimento').catch(() => null);

  const embed = new EmbedBuilder().setColor(GREEN).setTitle('💬 Seu bot de atendimento está pronto!')
    .setDescription([
      `Válido até **${dateBR(expires)}** (${days} dias).`,
      '',
      `**Painel:** ${login}`,
      `**Usuário:** \`${username}\``,
      `**Senha:** ||\`${password}\`||`,
      '',
      '**Como começar:**',
      '1. Entre no painel e abra **Bots de atendimento**.',
      '2. Em **IA**, escreva tudo sobre o seu negócio (preços, horário, entrega, pagamento).',
      '3. Em **Canais**, copie o código para o seu site ou o link do chat para a bio do Instagram.',
      '',
      `Teste agora: ${bot.chat_url}`,
      '-# Guarde a senha. Ninguém da equipe pede a sua senha.',
    ].join('\n'));
  const sent = await dm(guild.client, order.user_id, { embeds: [embed] });
  if (channel?.isTextBased()) {
    await channel.send({
      content: `<@${order.user_id}>`, allowedMentions: { users: [order.user_id] },
      ...say(sent ? '💬 **Bot de atendimento entregue!** Mandei o login e a senha na sua DM.' : `💬 **Bot de atendimento entregue!** Sua DM está fechada, então aqui vão os dados (só você e a equipe veem este canal).`),
    }).catch(() => null);
    if (!sent) await channel.send({ embeds: [embed] }).catch(() => null);
  }
  notify().push({ kind: 'sale', title: `Bot de atendimento vendido: ${order.user_tag || 'cliente'}`, body: `Conta ${username} criada, válida até ${dateBR(expires)}.`, link: `/dashboard/chatbots/${bot.id}`, dedupe: `cbsale:${order.id}` });
  logger.info(`Pedido #${order.id}: bot de atendimento #${bot.id} entregue para ${order.user_tag} (conta ${username}).`);
  return true;
}

async function onPaid(guild, order, product, channel) {
  if (isChatbotPlan(product)) return onPaidChatbot(guild, order, product, channel);
  const plan = planOf(product);
  if (!plan) { logger.info(`Pedido #${order.id}: "${order.product}" não é plano de bot (o nome não tem Basic, Pro, Premium ou Exclusive).`); return false; }
  const can = await eligible(guild);
  if (!can.ok) { logger.warn(`Pedido #${order.id}: não entreguei o bot porque ${can.why}. Coloque o seu ID em OWNER_IDS.`); return false; }
  const days = Number(product.botDays) > 0 ? Number(product.botDays) * Math.max(1, order.quantity || 1) : 30 * Math.max(1, order.quantity || 1);
  const { botId } = botInfo(guild);
  const label = BOT_PLANS[plan].label;
  // Cada pedido é entregue uma vez só (o pagamento pode ser confirmado por mais de um caminho).
  if (!get().prepare('INSERT OR IGNORE INTO bot_delivery_orders (order_id, created_at) VALUES (?, ?)').run(order.id, Date.now()).changes) return false;

  // Renovação: mesmo cliente com bot ativo (ou vencido) → só estende a validade e troca o plano.
  const cur = db.current(order.user_id, botId);
  if (cur?.account_id && (cur.status === 'active' || cur.status === 'expired')) {
    const base = cur.expires_at && cur.expires_at > Date.now() ? cur.expires_at : Date.now();
    const expires = base + days * DAY;
    db.update(cur.id, { status: cur.target_guild_id ? 'active' : 'invite', plan, expires_at: expires, reminded_at: null, expired_notified_at: null, product: order.product, order_id: order.id });
    accounts().update(cur.account_id, { expires_at: expires, plan: label, modules: BOT_PLANS[plan].modules, enabled: 1 });
    require('../services/plans').invalidate();
    registerSale(order, label, cur.bot_name).catch(() => null);
    const text = `🔁 **Bot renovado!** Plano **${label}** válido até **${dateBR(expires)}**.`;
    if (channel?.isTextBased()) await channel.send({ content: `<@${order.user_id}>`, ...say(text), allowedMentions: { users: [order.user_id] } }).catch(() => null);
    await dm(guild.client, order.user_id, say(text));
    logger.info(`Pedido #${order.id}: bot de ${order.user_tag} renovado até ${dateBR(expires)}.`);
    notify().push({ kind: 'sale', title: `Renovação: ${order.user_tag || 'cliente'}`, body: `Plano ${label} até ${dateBR(expires)}.`, link: '/dashboard/central/deliveries', dedupe: `renew:${order.id}` });
    return true;
  }

  const row = db.create({
    guild_id: guild.id, order_id: order.id, user_id: order.user_id, user_tag: order.user_tag, product: order.product,
    bot_id: botId, plan, status: 'form', expires_at: Date.now() + days * DAY,
  });
  const embed = new EmbedBuilder().setColor(GREEN).setTitle('🤖 Agora é só personalizar o seu bot')
    .setDescription([
      `Plano **${label}** • ${days} dias.`,
      '',
      'Clique no botão abaixo e coloque **o nome do bot**, a **logo** e o **banner**.',
      'Na hora você recebe o **login e a senha** do seu painel e o **link para adicionar o bot** no seu servidor.',
    ].join('\n'));
  const payload = { embeds: [embed], components: [formButton(row.id)] };
  if (channel?.isTextBased()) await channel.send({ content: `<@${order.user_id}>`, ...payload, allowedMentions: { users: [order.user_id] } }).catch(() => null);
  await dm(guild.client, order.user_id, payload);
  logger.info(`Pedido #${order.id}: entrega do bot ${label} iniciada para ${order.user_tag}.`);
  return true;
}

const accounts = () => require('../database/repositories/clientAccounts');
const notify = () => require('../services/notify');

// ───────────────────────── 2. Formulário ─────────────────────────

function own(interaction, row) {
  if (!row) return 'Essa entrega não existe mais.';
  if (row.user_id !== interaction.user.id) return 'Só quem comprou pode preencher isso.';
  return null;
}

async function handleForm(interaction, id) {
  const row = db.find(id);
  const err = own(interaction, row);
  if (err) return interaction.reply(fail(err));
  const nameInput = new TextInputBuilder().setCustomId('name').setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(32).setRequired(true).setPlaceholder('Ex.: Guardião da Cidade');
  if (row.bot_name) nameInput.setValue(row.bot_name);
  const bioInput = new TextInputBuilder().setCustomId('bio').setStyle(TextInputStyle.Paragraph).setMaxLength(190).setRequired(false).setPlaceholder('Ex.: Bot oficial do servidor. Abra um ticket em #suporte.');
  if (row.bio) bioInput.setValue(row.bio);
  const modal = new ModalBuilder().setCustomId(`bd:submit:${row.id}`).setTitle('Personalizar meu bot').addLabelComponents(
    new LabelBuilder().setLabel('Nome do bot').setTextInputComponent(nameInput),
    new LabelBuilder().setLabel('Logo (foto do bot)').setDescription('PNG, JPG ou GIF, até 8 MB. Quadrada fica melhor.')
      .setFileUploadComponent((row.logo ? new FileUploadBuilder().setCustomId('logo').setMinValues(0).setMaxValues(1).setRequired(false) : new FileUploadBuilder().setCustomId('logo').setMinValues(1).setMaxValues(1).setRequired(true))),
    new LabelBuilder().setLabel('Banner (opcional)').setDescription('Imagem larga, de preferência 680 x 240.')
      .setFileUploadComponent(new FileUploadBuilder().setCustomId('banner').setMinValues(0).setMaxValues(1).setRequired(false)),
    new LabelBuilder().setLabel('Descrição (opcional)').setDescription('Aparece no perfil do bot.').setTextInputComponent(bioInput),
  );
  return interaction.showModal(modal);
}

async function download(att) {
  if (!att) return null;
  if (!IMAGE_TYPES.includes(String(att.contentType || '').split(';')[0])) throw new Error('Envie a imagem em PNG, JPG, GIF ou WEBP.');
  if (att.size > MAX_IMAGE) throw new Error('A imagem passou de 8 MB. Envie uma menor.');
  const res = await fetch(att.url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error('Não consegui baixar a imagem. Tente de novo.');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE) throw new Error('A imagem passou de 8 MB. Envie uma menor.');
  return { data: buf, type: att.contentType.split(';')[0] };
}

const files = (interaction, cid) => {
  try { return interaction.fields.getUploadedFiles(cid)?.first() || null; } catch { return null; }
};

async function handleSubmit(interaction, id) {
  const row = db.find(id);
  const err = own(interaction, row);
  if (err) return interaction.reply(fail(err));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const name = interaction.fields.getTextInputValue('name').trim().replace(/\s+/g, ' ');
  let bio = '';
  try { bio = interaction.fields.getTextInputValue('bio').trim(); } catch { /* opcional */ }
  if (name.length < 2) return interaction.editReply(say('❌ Coloque um nome com pelo menos 2 letras.', 0xef4444));
  let logo; let banner;
  try {
    logo = await download(files(interaction, 'logo'));
    banner = await download(files(interaction, 'banner'));
  } catch (e) {
    return interaction.editReply(say(`❌ ${e.message}`, 0xef4444));
  }
  const fields = { bot_name: name, bio: bio || null };
  if (logo) Object.assign(fields, { logo: logo.data, logo_type: logo.type });
  if (banner) Object.assign(fields, { banner: banner.data, banner_type: banner.type });
  let current = db.update(row.id, fields);

  // Já ativo: só reaplica o visual no servidor.
  if (current.status === 'active' && current.target_guild_id) {
    const guild = require('../bot/registry').findGuild(current.target_guild_id);
    const r = guild ? await applyProfile(guild, current) : { ok: false, error: 'o bot não está mais no servidor' };
    return interaction.editReply(say(r.ok ? `✅ Visual atualizado no servidor **${guild.name}**.` : `⚠️ Salvei, mas não consegui aplicar agora: ${r.error}.`, r.ok ? GREEN : 0xf59e0b));
  }

  // Primeira vez: cria a conta, registra a venda e manda o convite.
  let creds = null;
  if (!current.account_id) {
    try {
      creds = await createAccount(current);
      current = db.update(current.id, { account_id: creds.id, status: 'invite' });
    } catch (e) {
      logger.error(`Entrega #${current.id}: não consegui criar a conta (${e.message})`);
      db.update(current.id, { last_error: e.message });
      return interaction.editReply(say('❌ Não consegui criar a sua conta agora. A equipe já foi avisada; tente de novo em alguns minutos.', 0xef4444));
    }
    const order = current.order_id ? require('../database/repositories/store').find(current.order_id) : null;
    if (order) registerSale(order, BOT_PLANS[current.plan]?.label || current.plan, name).catch((e) => logger.warn(`Central: ${e.message}`));
    notify().push({ kind: 'delivery', title: `${current.user_tag || 'Cliente'} personalizou o bot`, body: `Bot "${name}", plano ${BOT_PLANS[current.plan]?.label || current.plan}. Login criado: ${creds.username}. Falta ele adicionar o bot no servidor.`, link: '/dashboard/central/deliveries', dedupe: `form:${current.id}` });
  }

  const { invite } = botInfo(require('../bot/registry').findGuild(current.guild_id) || interaction.guild || { id: current.guild_id, client: interaction.client });
  const payload = invitePayload(current, creds, invite);
  await interaction.editReply(payload);
  if (creds) await dm(interaction.client, current.user_id, payload);
  return null;
}

function invitePayload(row, creds, invite) {
  const cfg = require('../config');
  const url = cfg.bridge?.panelUrl || cfg.web?.baseUrl || '';
  const base = /localhost|127\.0\.0\.1/.test(url) ? '' : url;
  const lines = [
    `Tudo certo, **${row.bot_name}** está pronto!`,
    '',
    '**1. Adicione o bot ao seu servidor** pelo botão abaixo.',
    'Assim que ele entrar, já aparece com o nome, a logo e o banner que você escolheu.',
  ];
  if (creds) {
    lines.push('', '**2. Seu painel**', `Site: ${base ? `${base.replace(/\/$/, '')}/cliente` : 'Área do Cliente do site'}`, `Usuário: \`${creds.username}\``, `Senha: \`${creds.password}\``, '-# Guarde essa senha. Ela não aparece de novo.');
  }
  lines.push('', `Válido até **${dateBR(row.expires_at)}**. Avisamos antes de vencer.`);
  const buttons = [];
  if (invite) buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(invite).setEmoji('➕').setLabel('Adicionar o bot'));
  buttons.push(new ButtonBuilder().setCustomId(`bd:here:${row.id}`).setStyle(ButtonStyle.Secondary).setEmoji('🏠').setLabel('O bot já está no meu servidor'));
  buttons.push(new ButtonBuilder().setCustomId(`bd:form:${row.id}`).setStyle(ButtonStyle.Secondary).setEmoji('🎨').setLabel('Trocar nome ou imagens'));
  return { embeds: [new EmbedBuilder().setColor(GREEN).setTitle('✅ Seu bot está pronto').setDescription(lines.join('\n'))], components: [new ActionRowBuilder().addComponents(buttons)] };
}

// ───────────────────────── Conta e Central ─────────────────────────

function newPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(10), (b) => abc[b % abc.length]).join('');
}

function newUsername(tag) {
  const repo = accounts();
  const base = (String(tag || 'cliente').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._-]/g, '').slice(0, 24) || 'cliente').padEnd(3, '0');
  if (!repo.findByUsername(base)) return base;
  for (let i = 0; i < 50; i++) {
    const u = `${base}${crypto.randomInt(10, 9999)}`;
    if (!repo.findByUsername(u)) return u;
  }
  return `cliente${Date.now().toString(36)}`;
}

async function createAccount(row) {
  const svc = require('../services/clientAccounts');
  const username = newUsername(row.user_tag);
  const password = newPassword();
  const plan = BOT_PLANS[row.plan] || BOT_PLANS.basic;
  const created = accounts().create({
    username, password_hash: await svc.hashPassword(password), display_name: row.bot_name, bot_id: row.bot_id,
    plan: plan.label, expires_at: row.expires_at, modules: plan.modules, enabled: true, created_by: 'loja',
    support: 'Abra um ticket no servidor onde você comprou.',
  });
  // Até o bot entrar no servidor do cliente, a conta não acessa nenhum servidor ('0').
  accounts().update(created.id, { guild_ids: ['0'] });
  require('../services/plans').invalidate();
  return { id: created.id, username, password };
}

/** Lança a venda na Central DRN (cliente + venda paga). */
async function registerSale(order, label, botName, projectName = 'Bot DRN') {
  const biz = require('../services/business');
  const d = get();
  let client = d.prepare('SELECT * FROM biz_clients WHERE discord = ? ORDER BY id DESC LIMIT 1').get(order.user_id);
  if (!client) client = biz.create('clients', { name: (order.user_tag || 'Cliente').slice(0, 80), discord: order.user_id, email: order.payer_email || '', notes: 'Criado pela loja automaticamente.' });
  let project = d.prepare('SELECT * FROM biz_projects WHERE name = ? LIMIT 1').get(projectName);
  if (!project) project = biz.create('projects', { name: projectName, kind: 'bot' });
  const deal = biz.create('deals', {
    title: `${projectName === 'Bot DRN' ? `Bot DRN ${label}` : label}${botName ? ` • ${botName}` : ''} (pedido #${order.id})`.slice(0, 100),
    client_id: client.id, project_id: project.id, total: Number(order.total) || 0, status: 'entregue',
    notes: `Venda automática pela loja. Produto: ${order.quantity}x ${order.product}.`,
  });
  if (deal.total > 0) { biz.pay(deal.id, { part: 'deposit' }); biz.pay(deal.id, { part: 'final' }); }
  return deal;
}

// ───────────────────────── 3. Bot entra no servidor ─────────────────────────

async function applyProfile(guild, row) {
  const opts = { nick: row.bot_name?.slice(0, 32) || null, reason: 'Bot personalizado pelo cliente' };
  if (row.logo) opts.avatar = `data:${row.logo_type || 'image/png'};base64,${Buffer.from(row.logo).toString('base64')}`;
  if (row.banner) opts.banner = `data:${row.banner_type || 'image/png'};base64,${Buffer.from(row.banner).toString('base64')}`;
  if (row.bio) opts.bio = row.bio;
  try {
    await guild.members.editMe(opts);
    db.update(row.id, { applied_at: Date.now(), last_error: null });
    return { ok: true };
  } catch (e) {
    // Sem as imagens (ex.: GIF sem suporte), pelo menos o nome.
    try { await guild.members.editMe({ nick: opts.nick, reason: opts.reason }); } catch { /* sem permissão */ }
    db.update(row.id, { last_error: e.message.slice(0, 300) });
    logger.warn(`Entrega #${row.id}: não consegui aplicar o perfil em ${guild.name} (${e.message})`);
    return { ok: false, error: e.message };
  }
}

async function bind(guild, row) {
  const taken = db.byGuild(guild.id);
  if (taken && taken.id !== row.id && taken.status === 'active') return { ok: false, error: 'Esse servidor já tem um bot ativo de outra compra.' };
  if (row.account_id) {
    accounts().update(row.account_id, { guild_ids: [guild.id] });
    require('../services/plans').invalidate();
  }
  const fresh = db.update(row.id, { target_guild_id: guild.id, status: row.expires_at && row.expires_at <= Date.now() ? 'expired' : 'active' });
  const r = await applyProfile(guild, fresh);
  const text = `✅ **${fresh.bot_name || 'Seu bot'}** foi ativado em **${guild.name}**!${r.ok ? '' : '\n⚠️ Não consegui trocar a foto ou o banner agora. Use o botão "Trocar nome ou imagens" para tentar de novo.'}\nEntre no painel com o seu login para configurar tudo.`;
  await dm(guild.client, fresh.user_id, say(text));
  logger.info(`Entrega #${row.id}: bot ativado em ${guild.name} (${guild.id}).`);
  notify().push({ kind: 'delivery', title: `Bot ativado em ${guild.name}`, body: `${fresh.bot_name || 'Bot'} de ${fresh.user_tag || fresh.user_id}.${r.ok ? '' : ' Não consegui trocar a foto ou o banner.'}`, link: '/dashboard/central/deliveries', dedupe: `bind:${row.id}:${guild.id}` });
  return { ok: true, profile: r.ok };
}

/** Evento de entrada do bot num servidor: liga à entrega de quem adicionou (ou do dono do servidor). */
async function onGuildJoin(guild) {
  const botId = guild.client.botId || 'main';
  const waiting = db.waiting(botId);
  if (!waiting.length) return;
  const people = new Set([guild.ownerId]);
  try {
    const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.BotAdd, limit: 5 });
    const entry = logs.entries.find((e) => e.target?.id === guild.client.user.id);
    if (entry?.executorId) people.add(entry.executorId);
  } catch { /* sem permissão de registro de auditoria */ }
  const row = waiting.find((r) => people.has(r.user_id));
  if (row) await bind(guild, row);
}

async function handleHere(interaction, id) {
  const row = db.find(id);
  const err = own(interaction, row);
  if (err) return interaction.reply(fail(err));
  return interaction.showModal(new ModalBuilder().setCustomId(`bd:heresub:${row.id}`).setTitle('Meu servidor').addLabelComponents(
    new LabelBuilder().setLabel('ID do servidor').setDescription('Clique com o botão direito no servidor → Copiar ID do servidor.')
      .setTextInputComponent(new TextInputBuilder().setCustomId('guild').setStyle(TextInputStyle.Short).setMinLength(15).setMaxLength(22).setRequired(true).setPlaceholder('Ex.: 123456789012345678')),
  ));
}

async function handleHereSubmit(interaction, id) {
  const row = db.find(id);
  const err = own(interaction, row);
  if (err) return interaction.reply(fail(err));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const gid = interaction.fields.getTextInputValue('guild').trim();
  if (!/^\d{15,22}$/.test(gid)) return interaction.editReply(say('❌ ID inválido. São só números.', 0xef4444));
  const registry = require('../bot/registry');
  const guild = registry.findGuild(gid);
  if (!guild || String(registry.botIdOf(gid)) !== String(row.bot_id)) return interaction.editReply(say('❌ O bot ainda não está nesse servidor. Adicione pelo botão **Adicionar o bot** e tente de novo.', 0xef4444));
  const member = await guild.members.fetch(interaction.user.id).catch(() => null);
  if (!member || !(guild.ownerId === member.id || member.permissions.has(PermissionFlagsBits.ManageGuild))) {
    return interaction.editReply(say('❌ Você precisa ser dono ou administrador desse servidor.', 0xef4444));
  }
  if (row.target_guild_id && row.target_guild_id !== gid && row.status === 'active') {
    return interaction.editReply(say('❌ Seu bot já está ativo em outro servidor. Fale com a equipe para trocar.', 0xef4444));
  }
  const r = await bind(guild, row);
  return interaction.editReply(say(r.ok ? `✅ Pronto! Bot ativado em **${guild.name}**.` : `❌ ${r.error}`, r.ok ? GREEN : 0xef4444));
}

// ───────────────────────── 4. Vencimento ─────────────────────────

const skipped = new Set();

/** Pedidos de plano pagos nos últimos 3 dias que ainda não tiveram entrega (ex.: pagos antes desta atualização). */
async function catchUp() {
  const since = Date.now() - 3 * DAY;
  const rows = get().prepare(`SELECT * FROM store_orders WHERE status IN ('paid', 'delivered') AND COALESCE(paid_at, delivered_at, created_at) > ?
    AND id NOT IN (SELECT order_id FROM bot_delivery_orders) ORDER BY id`).all(since);
  const settings = require('../services/settingsService');
  for (const o of rows) {
    if (skipped.has(o.id)) continue;
    skipped.add(o.id);
    const guild = require('../bot/registry').findGuild(o.guild_id);
    if (!guild) continue;
    const product = settings.get(guild.id, 'store').products.find((p) => p.name === o.product) || { name: o.product };
    if (!planOf(product)) continue;
    const channel = o.channel_id ? guild.channels.cache.get(o.channel_id) : null;
    await onPaid(guild, o, product, channel).catch((e) => logger.warn(`Pedido #${o.id}: ${e.message}`));
  }
}

async function sweep() {
  const now = Date.now();
  const client = require('../bot/registry').primary();
  if (!client?.isReady()) return;
  await catchUp().catch((e) => logger.warn(`Pedidos pendentes de entrega: ${e.message}`));
  for (const row of db.dueReminders(now)) {
    const days = Math.max(1, Math.ceil((row.expires_at - now) / DAY));
    await dm(client, row.user_id, say(`⏰ O seu bot **${row.bot_name || ''}** vence em **${days} dia${days > 1 ? 's' : ''}** (${dateBR(row.expires_at)}).\nPara renovar, é só comprar o plano de novo na loja: a validade soma sozinha.`, 0xf59e0b));
    db.update(row.id, { reminded_at: now });
    notify().push({ kind: 'expiring', title: `Bot de ${row.user_tag || 'cliente'} vence em ${days} dia(s)`, body: `${row.bot_name || ''} • ${dateBR(row.expires_at)}. O cliente já foi avisado na DM.`, link: '/dashboard/central/deliveries', dedupe: `remind:${row.id}:${row.expires_at}` });
  }
  for (const row of db.dueExpired(now)) {
    db.update(row.id, { status: 'expired', expired_notified_at: now });
    require('../services/plans').invalidate();
    await dm(client, row.user_id, say(`⛔ O plano do seu bot **${row.bot_name || ''}** venceu e os recursos foram pausados.\nCompre o plano de novo na loja para voltar na hora, com tudo que você já configurou.`, 0xef4444));
    logger.info(`Entrega #${row.id}: plano vencido (${row.user_tag}).`);
    notify().push({ kind: 'expired', title: `Bot de ${row.user_tag || 'cliente'} venceu`, body: `${row.bot_name || ''}: os recursos foram pausados até ele renovar.`, link: '/dashboard/central/deliveries', dedupe: `expired:${row.id}:${row.expires_at}` });
  }
}

// ───────────────────────── 5. Painel do dono (Central) ─────────────────────────

const STATUS_LABEL = { form: 'Esperando o formulário', invite: 'Esperando adicionar o bot', active: 'Ativo', expired: 'Vencido' };

function listAll() {
  const registry = require('../bot/registry');
  return get().prepare('SELECT id, guild_id, order_id, user_id, user_tag, product, bot_id, plan, account_id, bot_name, bio, target_guild_id, status, expires_at, applied_at, last_error, created_at, (logo IS NOT NULL) AS has_logo, (banner IS NOT NULL) AS has_banner FROM bot_deliveries ORDER BY id DESC LIMIT 500').all().map((r) => {
    const acc = r.account_id ? accounts().find(r.account_id) : null;
    const g = r.target_guild_id ? registry.findGuild(r.target_guild_id) : null;
    const paused = acc && !acc.enabled;
    return {
      ...r, plan_label: BOT_PLANS[r.plan]?.label || r.plan, username: acc?.username || null, paused,
      status_label: paused ? 'Pausado' : STATUS_LABEL[r.status] || r.status,
      guild_name: g?.name || null, guild_members: g?.memberCount || null, bot_in_guild: !!g,
      days_left: r.expires_at ? Math.ceil((r.expires_at - Date.now()) / DAY) : null,
    };
  });
}

/** Ações do dono: extend (dias) | pause | resume | reapply | password */
async function adminAction(id, action, body = {}) {
  const row = db.find(id);
  if (!row) throw Object.assign(new Error('Entrega não encontrada.'), { status: 404 });
  const plans = require('../services/plans');
  if (action === 'extend') {
    const days = Math.min(3650, Math.max(1, Math.floor(Number(body.days) || 30)));
    const base = row.expires_at && row.expires_at > Date.now() ? row.expires_at : Date.now();
    const expires = base + days * DAY;
    const status = row.status === 'expired' ? (row.target_guild_id ? 'active' : row.account_id ? 'invite' : 'form') : row.status;
    db.update(row.id, { expires_at: expires, status, reminded_at: null, expired_notified_at: null });
    if (row.account_id) accounts().update(row.account_id, { expires_at: expires });
    plans.invalidate();
    const client = require('../bot/registry').primary();
    if (client) await dm(client, row.user_id, say(`🎁 Seu bot **${row.bot_name || ''}** ganhou mais **${days} dias**. Agora vale até **${dateBR(expires)}**.`));
    return { ok: true, expires_at: expires };
  }
  if (action === 'pause' || action === 'resume') {
    if (!row.account_id) throw new Error('Este cliente ainda não preencheu o formulário.');
    accounts().update(row.account_id, { enabled: action === 'resume' });
    plans.invalidate();
    return { ok: true };
  }
  if (action === 'reapply') {
    const guild = row.target_guild_id ? require('../bot/registry').findGuild(row.target_guild_id) : null;
    if (!guild) throw new Error('O bot não está no servidor do cliente.');
    const r = await applyProfile(guild, row);
    if (!r.ok) throw new Error(`O Discord recusou: ${r.error}`);
    return { ok: true };
  }
  if (action === 'password') {
    if (!row.account_id) throw new Error('Este cliente ainda não tem conta.');
    const password = newPassword();
    accounts().update(row.account_id, { password_hash: await require('../services/clientAccounts').hashPassword(password), failed_logins: 0, locked_until: null });
    return { ok: true, username: accounts().find(row.account_id)?.username, password };
  }
  throw new Error('Ação inválida.');
}

module.exports = { listAll, adminAction, planOf, isChatbotPlan, onPaid, onGuildJoin, handleForm, handleSubmit, handleHere, handleHereSubmit, sweep, registerSale, _db: db };
