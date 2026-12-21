'use strict';

const { MessagePayload, Message, MessageFlags } = require('discord.js');

/**
 * Aparência das mensagens: todo embed com título que o bot manda num servidor ganha
 * o nome e o ícone do servidor no topo, o nome e a foto do bot no rodapé e o horário.
 * Fica num ponto só (MessagePayload), então vale para send, edit, reply e painéis.
 * Cada servidor liga, desliga e escolhe o texto do rodapé em Configurações.
 */

const DEFAULT = Object.freeze({ enabled: true, header: true, footerText: '', timestamp: true, thumbnail: true, banner: true, layout: 'box', boxStyle: 'clean' });

function styleFor(guildId) {
  try {
    const g = require('../services/settingsService').get(guildId, 'general');
    return { ...DEFAULT, ...(g.embedStyle || {}) };
  } catch { return DEFAULT; }
}

/** Decora uma lista de embeds (JSON da API). Não mexe no que já foi preenchido. */
function decorate(embeds, guild, client, { panel = false } = {}) {
  if (!Array.isArray(embeds) || !embeds.length || !guild?.id) return embeds;
  const s = styleFor(guild.id);
  if (!s.enabled) return embeds;
  const guildIcon = typeof guild.iconURL === 'function' ? guild.iconURL({ size: 128 }) : null;
  const guildBanner = typeof guild.bannerURL === 'function' ? guild.bannerURL({ size: 1024 }) : null;
  const botName = client?.user?.username || 'Bot';
  const botIcon = client?.user?.displayAvatarURL?.({ size: 128 }) || undefined;
  // Várias mensagens empilhadas parecem uma só: topo só na primeira, rodapé só na última.
  const titled = embeds.map((e, i) => (e && e.title ? i : -1)).filter((i) => i >= 0);
  if (!titled.length) return embeds;
  const firstI = titled[0];
  const lastI = titled[titled.length - 1];
  return embeds.map((e, i) => {
    if (!e || !e.title) return e;
    const out = { ...e };
    if (i === firstI) {
      if (s.header && !out.author) out.author = { name: guild.name.slice(0, 256), ...(guildIcon ? { icon_url: guildIcon } : {}) };
      if (s.thumbnail && guildIcon && !out.thumbnail) out.thumbnail = { url: guild.iconURL({ size: 256 }) };
    }
    // Painéis (mensagens com botões ou menus) ganham o banner do servidor embaixo, se ele tiver um.
    if (i === lastI && panel && s.banner && guildBanner && !embeds.some((x) => x?.image)) out.image = { url: guildBanner };
    if (i === lastI) {
      if (!out.footer) out.footer = { text: (s.footerText || botName).slice(0, 2048), ...(botIcon ? { icon_url: botIcon } : {}) };
      else if (!out.footer.icon_url && botIcon) out.footer = { ...out.footer, icon_url: botIcon };
      if (s.timestamp && !out.timestamp) out.timestamp = new Date().toISOString();
    }
    return out;
  });
}

// ───────────── Formato novo do Discord (caixa com texto, separador e botões dentro) ─────────────
// Tipos de componente da API (Components V2).
const T = { ROW: 1, SECTION: 9, TEXT: 10, THUMB: 11, GALLERY: 12, SEP: 14, CONTAINER: 17 };
const V2 = MessageFlags.IsComponentsV2;
const MAX_TEXT = 3900;
const MAX_COMPONENTS = 40;

const colorInt = (c) => (typeof c === 'number' ? c : typeof c === 'string' && /^#?[0-9a-f]{6}$/i.test(c) ? parseInt(c.replace('#', ''), 16) : null);
const unix = (ts) => Math.floor((ts ? new Date(ts).getTime() : Date.now()) / 1000);

/** Uma embed (JSON da API, já decorada) vira os componentes de dentro da caixa. */
function embedParts(e, first, clean = false) {
  const parts = [];
  const top = [];
  if (e.author?.name) top.push(`-# ${e.author.url ? `[${e.author.name}](${e.author.url})` : e.author.name}`);
  if (e.title) top.push(`${clean ? '###' : '##'} ${e.url ? `[${e.title}](${e.url})` : e.title}`);
  if (e.description) top.push(e.description);
  const headText = top.join('\n');
  const thumb = e.thumbnail?.url;
  if (headText && thumb) {
    parts.push({ type: T.SECTION, components: [{ type: T.TEXT, content: headText }], accessory: { type: T.THUMB, media: { url: thumb } } });
  } else if (headText) {
    parts.push({ type: T.TEXT, content: headText });
  } else if (thumb) {
    parts.push({ type: T.GALLERY, items: [{ media: { url: thumb } }] });
  }
  if (Array.isArray(e.fields) && e.fields.length) {
    parts.push({ type: T.SEP, divider: false, spacing: 1 });
    parts.push({ type: T.TEXT, content: e.fields.map((f) => `**${f.name}**\n${f.value}`).join('\n\n') });
  }
  if (e.image?.url) parts.push({ type: T.GALLERY, items: [{ media: { url: e.image.url } }] });
  void first;
  return parts;
}

function textSize(list) {
  let n = 0;
  const walk = (c) => {
    if (!c) return;
    if (typeof c.content === 'string') n += c.content.length;
    (c.components || []).forEach(walk);
  };
  list.forEach(walk);
  return n;
}
function countComponents(list) {
  let n = 0;
  const walk = (c) => { n += 1; (c.components || []).forEach(walk); if (c.accessory) n += 1; (c.items || []).forEach(() => {}); };
  list.forEach(walk);
  return n;
}

/**
 * Monta o corpo no formato novo: tudo dentro de uma caixa com a cor da mensagem,
 * linha separando o texto dos botões e o rodapé com o horário embaixo.
 * Devolve null quando não dá (texto grande demais, arquivos, enquete): aí fica a embed.
 */
function toBox(body, { clean = false } = {}) {
  const embeds = (body.embeds || []).filter(Boolean);
  if (!embeds.length) return null;
  const inner = [];
  let footer = null;
  let ts = null;
  embeds.forEach((e, i) => {
    if (i > 0) inner.push({ type: T.SEP, divider: true, spacing: 2 });
    inner.push(...embedParts(e, i === 0, clean));
    if (e.footer?.text) footer = e.footer.text;
    if (e.timestamp) ts = e.timestamp;
  });
  const rows = (body.components || []).filter((r) => r && r.type === T.ROW);
  if (rows.length !== (body.components || []).length) return null; // já tem componentes de outro tipo
  if (rows.length) {
    inner.push({ type: T.SEP, divider: true, spacing: 1 });
    inner.push(...rows);
  }
  if (footer || ts) {
    if (!rows.length) inner.push({ type: T.SEP, divider: true, spacing: 1 });
    inner.push({ type: T.TEXT, content: `-# ${[footer, ts ? `<t:${unix(ts)}:f>` : null].filter(Boolean).join(' • ')}` });
  }
  const box = { type: T.CONTAINER, components: inner };
  const accent = colorInt(embeds.find((e) => e.color != null)?.color);
  if (accent != null) box.accent_color = accent;
  const out = [];
  if (body.content) out.push({ type: T.TEXT, content: body.content });
  out.push(box);
  if (textSize(out) > MAX_TEXT || countComponents(out) > MAX_COMPONENTS) return null;
  return out;
}

/** O que fazer com esta mensagem: só painéis (mensagens com botões ou menus) viram caixa. */
function shouldBox(payload, guild) {
  const body = payload.body;
  const t0 = payload.target;
  const targetMsg = t0 instanceof Message ? t0 : (t0 && typeof t0.isRepliable === 'function' ? t0.message : null);
  const onBoxMessage = !!targetMsg?.flags?.has?.(V2);
  if (!guild?.id || !body?.embeds?.length) return false;
  // Mensagem que já está no formato novo não aceita embed: a edição também vira caixa.
  if (onBoxMessage) return !payload.options?.__drnClassic;
  if (!body.components?.length) return false;
  if (payload.options?.__drnClassic || body.poll || body.sticker_ids?.length) return false;
  if (payload.files?.length || body.attachments?.length) return false;
  if (styleFor(guild.id).layout === 'classic') return false;
  const t = payload.target;
  // Botão clicado numa mensagem antiga (embed): resposta e atualização continuam no formato antigo.
  if (t && typeof t.isRepliable === 'function' && t.message && !t.message.flags?.has?.(V2)) return false;
  return true;
}

function applyBox(payload) {
  const comps = toBox(payload.body, { clean: payload.__drnClean });
  if (!comps) return false;
  const body = payload.body;
  const editingOld = payload.target instanceof Message && !payload.target.flags?.has?.(V2);
  delete body.embeds;
  delete body.content;
  if (editingOld) { body.content = ''; body.embeds = []; }
  body.components = comps;
  body.flags = (body.flags || 0) | V2;
  return true;
}

/** Linhas de botões de uma mensagem (no formato novo ficam dentro da caixa). */
function rowsOf(message) {
  const list = (message?.components || []).map((c) => (typeof c.toJSON === 'function' ? c.toJSON() : c));
  const box = list.find((c) => c.type === T.CONTAINER);
  return (box ? box.components : list).filter((c) => c.type === T.ROW);
}

/** Troca as linhas de botões mantendo o resto da mensagem (serve para os dois formatos). */
function withRows(message, rows) {
  const json = rows.map((r) => (typeof r.toJSON === 'function' ? r.toJSON() : r));
  if (!message?.flags?.has?.(V2)) return json;
  const list = message.components.map((c) => (typeof c.toJSON === 'function' ? c.toJSON() : c));
  return list.map((c) => {
    if (c.type !== T.CONTAINER) return c;
    const keep = c.components.filter((x) => x.type !== T.ROW);
    const firstRow = c.components.findIndex((x) => x.type === T.ROW);
    if (firstRow < 0) return { ...c, components: [...keep, ...json] };
    const before = c.components.slice(0, firstRow);
    const after = c.components.slice(firstRow).filter((x) => x.type !== T.ROW);
    return { ...c, components: [...before, ...json, ...after] };
  });
}

/** Primeira imagem grande de uma mensagem (embed ou caixa). */
function messageImage(message) {
  const fromEmbed = message?.embeds?.find((e) => e.image)?.image?.url;
  if (fromEmbed) return fromEmbed;
  let url = null;
  const walk = (c) => {
    if (url || !c) return;
    const j = typeof c.toJSON === 'function' ? c.toJSON() : c;
    if (j.type === T.GALLERY && j.items?.length) url = j.items[j.items.length - 1].media?.url || null;
    (j.components || []).forEach(walk);
  };
  (message?.components || []).forEach(walk);
  return url;
}

/** Texto de uma mensagem no formato novo (para transcrições e o editor). */
function messageText(message) {
  const out = [];
  const walk = (c) => {
    const j = typeof c.toJSON === 'function' ? c.toJSON() : c;
    if (j.type === T.TEXT && j.content) out.push(j.content);
    (j.components || []).forEach(walk);
  };
  (message?.components || []).forEach(walk);
  return out.join('\n');
}

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  const original = MessagePayload.prototype.resolveBody;
  MessagePayload.prototype.resolveBody = function resolveBody(...args) {
    const already = !!this.body;
    const r = original.apply(this, args);
    if (!already && this.body?.embeds?.length) {
      try {
        const t = this.target;
        const guild = t?.guild || t?.channel?.guild || null;
        const box = shouldBox(this, guild);
        // Caixa simples (padrão): como um painel feito à mão, só título, texto, linha e botões.
        this.__drnClean = box && styleFor(guild.id).boxStyle !== 'full';
        if (!this.__drnClean) this.body.embeds = decorate(this.body.embeds, guild, t?.client, { panel: (this.body.components?.length || 0) > 0 });
        if (box) applyBox(this);
      } catch { /* aparência é opcional: nunca impede a mensagem */ }
    }
    return r;
  };
  // Painel antigo (embed) que não aceitou virar caixa na edição: tenta de novo no formato antigo.
  const originalEdit = Message.prototype.edit;
  Message.prototype.edit = async function edit(options) {
    try {
      return await originalEdit.call(this, options);
    } catch (err) {
      const plain = options && typeof options === 'object' && !(options instanceof MessagePayload) && !options.__drnClassic;
      if (!plain || this.flags?.has?.(V2) || !options.embeds?.length) throw err;
      return originalEdit.call(this, { ...options, __drnClassic: true });
    }
  };
}

module.exports = { install, decorate, DEFAULT, toBox, rowsOf, withRows, messageImage, messageText };
