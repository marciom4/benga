'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('../config');
const { formatDate } = require('./time');

const escapeHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Minimal, safe Discord-markdown renderer (input is escaped first). */
function renderMarkdown(text, resolveMention) {
  let html = escapeHtml(text);
  const codeBlocks = [];
  html = html.replace(/```(?:\w+\n)?([\s\S]*?)```/g, (_, code) => {
    codeBlocks.push(`<pre><code>${code}</code></pre>`);
    return `\u0000${codeBlocks.length - 1}\u0000`;
  });
  html = html
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<u>$1</u>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/\|\|([^|]+)\|\|/g, '<span class="spoiler">$1</span>')
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/&lt;(@!?|@&amp;|#)(\d{15,25})&gt;/g, (m, kind, id) => `<span class="mention">${escapeHtml(resolveMention(kind.replace('&amp;', '&'), id))}</span>`)
    .replace(/\n/g, '<br>');
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => codeBlocks[Number(i)]);
}

function renderEmbed(embed, resolveMention) {
  const color = embed.hexColor || '#22c55e';
  const parts = [`<div class="embed" style="border-left-color:${escapeHtml(color)}">`];
  if (embed.author?.name) parts.push(`<div class="embed-author">${escapeHtml(embed.author.name)}</div>`);
  if (embed.title) parts.push(`<div class="embed-title">${renderMarkdown(embed.title, resolveMention)}</div>`);
  if (embed.description) parts.push(`<div class="embed-desc">${renderMarkdown(embed.description, resolveMention)}</div>`);
  if (embed.fields?.length) {
    parts.push('<div class="embed-fields">');
    for (const f of embed.fields) {
      parts.push(`<div class="embed-field${f.inline ? ' inline' : ''}"><div class="fname">${renderMarkdown(f.name, resolveMention)}</div><div>${renderMarkdown(f.value, resolveMention)}</div></div>`);
    }
    parts.push('</div>');
  }
  if (embed.image?.url) parts.push(`<img class="embed-image" src="${escapeHtml(embed.image.url)}" alt="">`);
  if (embed.footer?.text) parts.push(`<div class="embed-footer">${escapeHtml(embed.footer.text)}</div>`);
  parts.push('</div>');
  return parts.join('');
}

/**
 * Builds an HTML transcript.
 * @param {object} opts { guild, channel, ticket, messages (oldest → newest), timezone, language }
 */
function buildTranscript({ guild, channel, ticket, messages, timezone, language }) {
  const resolveMention = (kind, id) => {
    if (kind.startsWith('@&')) return `@${guild.roles.cache.get(id)?.name || 'cargo'}`;
    if (kind === '#') return `#${guild.channels.cache.get(id)?.name || 'canal'}`;
    const m = guild.members.cache.get(id);
    return `@${m?.displayName || guild.client.users.cache.get(id)?.username || id}`;
  };

  const rows = messages.map((m) => {
    const avatar = m.author.displayAvatarURL({ size: 64, extension: 'png' });
    const name = m.member?.displayName || m.author.globalName || m.author.username;
    const color = m.member?.displayHexColor && m.member.displayHexColor !== '#000000' ? m.member.displayHexColor : '#e3e5e8';
    const attachments = [...m.attachments.values()].map((a) => (a.contentType?.startsWith('image/')
      ? `<a href="${escapeHtml(a.url)}" target="_blank" rel="noopener"><img class="attachment-img" src="${escapeHtml(a.url)}" alt="${escapeHtml(a.name)}"></a>`
      : `<a class="attachment" href="${escapeHtml(a.url)}" target="_blank" rel="noopener">📎 ${escapeHtml(a.name)}</a>`)).join('');
    const embeds = m.embeds.map((e) => renderEmbed(e, resolveMention)).join('');
    return `<div class="msg">
      <img class="avatar" src="${escapeHtml(avatar)}" alt="">
      <div class="body">
        <div class="meta"><span class="author" style="color:${escapeHtml(color)}">${escapeHtml(name)}</span>
          ${m.author.bot ? '<span class="bot">BOT</span>' : ''}
          <span class="time">${escapeHtml(formatDate(m.createdTimestamp, timezone, language))}</span></div>
        ${m.content ? `<div class="content">${renderMarkdown(m.content, resolveMention)}</div>` : ''}
        ${!m.content && !m.embeds.length && m.components?.length ? (() => { const txt = require('./embedStyle').messageText(m); return txt ? `<div class="content">${renderMarkdown(txt, resolveMention)}</div>` : ''; })() : ''}
        ${embeds}${attachments}
      </div></div>`;
  }).join('\n');

  const info = [
    ['Servidor', guild.name],
    ['Ticket', `#${ticket.number} — ${ticket.category_name || ''}`],
    ['Aberto por', ticket.opener_tag || ticket.opener_id],
    ['Aberto em', formatDate(ticket.opened_at, timezone, language)],
    ['Fechado em', formatDate(Date.now(), timezone, language)],
    ['Mensagens', String(messages.length)],
  ].map(([k, v]) => `<div><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`).join('');

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language || 'pt-BR')}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Transcript — ${escapeHtml(channel.name)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#313338;color:#dbdee1;font:15px/1.4 "gg sans","Segoe UI",Roboto,Helvetica,Arial,sans-serif}
header{background:#1e1f22;padding:24px 32px;border-bottom:1px solid #111}
header h1{margin:0 0 12px;font-size:20px;color:#fff}.info{display:flex;flex-wrap:wrap;gap:12px 28px;font-size:13px}
.info span{display:block;color:#949ba4;text-transform:uppercase;font-size:11px;letter-spacing:.04em}.info strong{color:#f2f3f5;font-weight:600}
main{padding:16px 0}.msg{display:flex;gap:16px;padding:6px 32px}.msg:hover{background:#2e3035}
.avatar{width:40px;height:40px;border-radius:50%;flex:none;margin-top:2px}.body{min-width:0;flex:1}
.meta{display:flex;align-items:center;gap:8px}.author{font-weight:600}.time{color:#949ba4;font-size:12px}
.bot{background:#5865f2;color:#fff;font-size:10px;padding:1px 5px;border-radius:3px;font-weight:600}
.content{white-space:normal;word-wrap:break-word}a{color:#00a8fc}code{background:#1e1f22;padding:2px 4px;border-radius:4px;font-size:13px}
pre{background:#1e1f22;padding:8px;border-radius:4px;overflow:auto}pre code{padding:0}
.mention{background:rgba(88,101,242,.3);color:#c9cdfb;padding:0 2px;border-radius:3px}.spoiler{background:#1e1f22;color:#1e1f22}.spoiler:hover{color:inherit}
.embed{background:#2b2d31;border-left:4px solid;border-radius:4px;padding:10px 14px;margin-top:6px;max-width:520px}
.embed-author{font-size:13px;font-weight:600;margin-bottom:4px}.embed-title{font-weight:700;color:#fff;margin-bottom:4px}
.embed-desc{font-size:14px}.embed-fields{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.embed-field{flex:1 1 100%;font-size:14px}
.embed-field.inline{flex:1 1 30%}.fname{font-weight:700;color:#fff}.embed-footer{font-size:12px;color:#949ba4;margin-top:8px}
.embed-image,.attachment-img{max-width:400px;max-height:300px;border-radius:4px;margin-top:6px;display:block}
.attachment{display:inline-block;margin-top:6px;background:#2b2d31;padding:8px 12px;border-radius:4px;text-decoration:none}
footer{text-align:center;color:#949ba4;font-size:12px;padding:24px}
</style></head><body>
<header><h1>#${escapeHtml(channel.name)}</h1><div class="info">${info}</div></header>
<main>${rows || '<p style="padding:0 32px;color:#949ba4">Nenhuma mensagem.</p>'}</main>
<footer>Transcript gerado automaticamente por ${escapeHtml(config.brandName)}</footer>
</body></html>`;
}

/** Fetches every message of a channel (oldest → newest), up to `max`. */
async function fetchAllMessages(channel, max = 5000) {
  const all = [];
  let before;
  while (all.length < max) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (!batch.size) break;
    all.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return all.reverse();
}

/** Saves a transcript to disk. Returns the relative file name. */
function saveTranscript(guildId, ticketId, html) {
  const dir = path.join(config.storage.transcriptsDir, guildId);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${ticketId}-${crypto.randomBytes(8).toString('hex')}.html`;
  fs.writeFileSync(path.join(dir, file), html, 'utf8');
  return `${guildId}/${file}`;
}

/** Resolves a stored transcript path safely (prevents path traversal). */
function resolveTranscriptPath(relative) {
  if (!relative || !/^\d{15,25}\/[\w-]+\.html$/.test(relative)) return null;
  const full = path.resolve(config.storage.transcriptsDir, relative);
  if (!full.startsWith(path.resolve(config.storage.transcriptsDir) + path.sep)) return null;
  return fs.existsSync(full) ? full : null;
}

module.exports = { buildTranscript, fetchAllMessages, saveTranscript, resolveTranscriptPath, escapeHtml };
