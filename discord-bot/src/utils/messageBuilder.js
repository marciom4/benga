'use strict';

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { applyDeep } = require('./placeholders');
const { COLORS } = require('../config/constants');

const isUrl = (v) => typeof v === 'string' && /^https?:\/\/\S+$/i.test(v);
const hexToInt = (hex) => (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : null);

/** Splits an array into chunks of `size`. */
const chunk = (arr, size) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

function buildEmbed(e) {
  const embed = new EmbedBuilder();
  let hasContent = false;
  if (e.title) { embed.setTitle(e.title.slice(0, 256)); hasContent = true; }
  if (e.url && isUrl(e.url) && e.title) embed.setURL(e.url);
  if (e.description) { embed.setDescription(e.description.slice(0, 4096)); hasContent = true; }
  const color = hexToInt(e.color);
  embed.setColor(color ?? COLORS.primary);
  if (e.author?.name) {
    embed.setAuthor({ name: e.author.name.slice(0, 256), iconURL: isUrl(e.author.icon_url) ? e.author.icon_url : undefined, url: isUrl(e.author.url) ? e.author.url : undefined });
    hasContent = true;
  }
  if (isUrl(e.thumbnail)) { embed.setThumbnail(e.thumbnail); hasContent = true; }
  if (isUrl(e.image)) { embed.setImage(e.image); hasContent = true; }
  if (e.footer?.text) {
    embed.setFooter({ text: e.footer.text.slice(0, 2048), iconURL: isUrl(e.footer.icon_url) ? e.footer.icon_url : undefined });
    hasContent = true;
  }
  if (e.timestamp) embed.setTimestamp(new Date());
  const fields = (e.fields || []).filter((f) => f?.name && f?.value).slice(0, 25);
  if (fields.length) {
    embed.addFields(fields.map((f) => ({ name: f.name.slice(0, 256), value: f.value.slice(0, 1024), inline: !!f.inline })));
    hasContent = true;
  }
  return hasContent ? embed : null;
}

/**
 * Converts a stored message payload into discord.js message options.
 * @param {object} payload { content, embeds, buttons }
 * @param {object} ctx placeholder context (see placeholders.buildContext)
 * @param {object} opts { components: extra ActionRows (appended), mention: 'everyone'|'here'|roleId }
 */
const LEGACY_UI = Object.values(require('../config/legacyPanels.json')._ui || {});
/** Painéis que ainda estão com o texto padrão antigo (nunca editado) saem com o texto novo. */
function upgradeLegacy(payload) {
  const e = payload?.embeds;
  if (!Array.isArray(e) || e.length !== 1 || payload.content) return payload;
  const hit = LEGACY_UI.find(([t, d]) => e[0]?.title === t && e[0]?.description === d);
  return hit ? { ...payload, embeds: [{ ...e[0], title: hit[2], description: hit[3] }] } : payload;
}

function buildMessage(payload, ctx = {}, opts = {}) {
  const p = applyDeep(upgradeLegacy(payload || {}), ctx);
  const out = { content: (p.content || '').slice(0, 2000), embeds: [], components: [] };

  for (const e of (p.embeds || []).slice(0, 10)) {
    const built = buildEmbed(e);
    if (built) out.embeds.push(built);
  }

  const linkButtons = (p.buttons || []).filter((b) => b?.label && isUrl(b.url)).slice(0, 25);
  const extraRows = opts.components || [];
  const freeRows = Math.max(0, 5 - extraRows.length);
  for (const group of chunk(linkButtons, 5).slice(0, freeRows)) {
    const row = new ActionRowBuilder();
    for (const b of group) {
      const btn = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(b.label.slice(0, 80)).setURL(b.url);
      if (b.emoji) {
        try { btn.setEmoji(b.emoji); } catch { /* invalid emoji: ignore */ }
      }
      row.addComponents(btn);
    }
    out.components.push(row);
  }
  out.components.push(...extraRows);

  // Mentions: only users by default; everyone/here/roles only if explicitly requested.
  const allowed = { parse: ['users'], roles: [] };
  if (opts.mention === 'everyone' || opts.mention === 'here') {
    out.content = `@${opts.mention} ${out.content}`.trim();
    allowed.parse.push('everyone');
  } else if (opts.mention && /^\d+$/.test(opts.mention)) {
    out.content = `<@&${opts.mention}> ${out.content}`.trim();
    allowed.roles.push(opts.mention);
  }
  if (opts.allowRoleMentions) allowed.parse.push('roles');
  out.allowedMentions = allowed;

  if (!out.content) delete out.content;
  if (!out.content && !out.embeds.length) {
    out.content = '​';
  }
  return out;
}

/** Quick status embeds for command responses. */
const quick = {
  success: (description, title) => new EmbedBuilder().setColor(COLORS.success).setDescription(`✅ ${description}`).setTitle(title || null),
  error: (description, title) => new EmbedBuilder().setColor(COLORS.danger).setDescription(`❌ ${description}`).setTitle(title || null),
  warning: (description, title) => new EmbedBuilder().setColor(COLORS.warning).setDescription(`⚠️ ${description}`).setTitle(title || null),
  info: (description, title) => new EmbedBuilder().setColor(COLORS.info).setDescription(description).setTitle(title || null),
};

module.exports = { buildMessage, buildEmbed, quick, hexToInt, isUrl, chunk };
