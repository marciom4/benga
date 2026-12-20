'use strict';

const { MessagePayload } = require('discord.js');

/**
 * Aparência das mensagens: todo embed com título que o bot manda num servidor ganha
 * o nome e o ícone do servidor no topo, o nome e a foto do bot no rodapé e o horário.
 * Fica num ponto só (MessagePayload), então vale para send, edit, reply e painéis.
 * Cada servidor liga, desliga e escolhe o texto do rodapé em Configurações.
 */

const DEFAULT = Object.freeze({ enabled: true, header: true, footerText: '', timestamp: true, thumbnail: true, banner: true });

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
        this.body.embeds = decorate(this.body.embeds, guild, t?.client, { panel: (this.body.components?.length || 0) > 0 });
      } catch { /* aparência é opcional: nunca impede a mensagem */ }
    }
    return r;
  };
}

module.exports = { install, decorate, DEFAULT };
