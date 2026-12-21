import { html, raw, ic, el, $, $$, esc } from '../ui.js';

const MAX_EMBEDS = 10;
const MAX_FIELDS = 25;
const MAX_BUTTONS = 25;
const COMMON_EMOJIS = ['✅', '❌', '⚠️', '📢', '🎉', '🎫', '📝', '💡', '🔒', '🔓', '⭐', '🔥', '❤️', '👋', '👍', '👎', '📌', '📅', '🛡️', '💬', '🎁', '🚀', '✨', '📣', '🔔', '🏆', '🎮', '🎵', '📚', '💎'];

export const DEFAULT_VARIABLES = ['{user}', '{user.name}', '{user.tag}', '{user.id}', '{user.avatar}', '{server}', '{server.icon}', '{memberCount}'];

const blankEmbed = () => ({ title: '', description: '', color: '#22c55e', fields: [], timestamp: false });
const clone = (v) => JSON.parse(JSON.stringify(v));

export function normalizePayload(p) {
  const v = clone(p || {});
  return {
    content: v.content || '',
    embeds: (v.embeds || []).map((e) => ({ ...blankEmbed(), ...e, author: e.author || {}, footer: e.footer || {}, fields: e.fields || [] })),
    buttons: v.buttons || [],
  };
}

/** Strips empty values so the payload validates cleanly on the server. */
export function cleanPayload(p) {
  const nz = (s) => (typeof s === 'string' && s.trim() ? s : undefined);
  return {
    content: p.content || '',
    embeds: p.embeds.map((e) => {
      const out = {
        title: nz(e.title), url: nz(e.url), description: nz(e.description), color: nz(e.color),
        thumbnail: nz(e.thumbnail), image: nz(e.image), timestamp: !!e.timestamp,
        fields: (e.fields || []).filter((f) => nz(f.name) && nz(f.value)).map((f) => ({ name: f.name, value: f.value, inline: !!f.inline })),
      };
      if (nz(e.author?.name)) out.author = { name: e.author.name, icon_url: nz(e.author.icon_url), url: nz(e.author.url) };
      if (nz(e.footer?.text)) out.footer = { text: e.footer.text, icon_url: nz(e.footer.icon_url) };
      return out;
    }),
    buttons: p.buttons.filter((b) => nz(b.label) && nz(b.url)).map((b) => ({ label: b.label, url: b.url, emoji: nz(b.emoji) })),
  };
}

// ───────────────────────────── Discord markdown preview ─────────────────────────────

export function renderDiscordMarkdown(text, lookups = {}) {
  let s = esc(text || '');
  const codes = [];
  s = s.replace(/```(?:\w+\n)?([\s\S]*?)```/g, (_, c) => { codes.push(`<pre class="dc-code" style="display:block;padding:8px">${c}</pre>`); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/`([^`\n]+)`/g, (_, c) => { codes.push(`<span class="dc-code">${c}</span>`); return `\u0000${codes.length - 1}\u0000`; });
  s = s
    .replace(/^### (.+)$/gm, '<strong style="font-size:16px">$1</strong>')
    .replace(/^## (.+)$/gm, '<strong style="font-size:18px">$1</strong>')
    .replace(/^# (.+)$/gm, '<strong style="font-size:21px">$1</strong>')
    .replace(/^-# (.+)$/gm, '<span style="font-size:12px;color:#949ba4">$1</span>')
    .replace(/^&gt; (.+)$/gm, '<span class="dc-quote">$1</span>')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<u>$1</u>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/(^|\s)_([^_\n]+)_(?=\s|$)/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/\|\|([^|]+)\|\|/g, '<span class="dc-spoiler">$1</span>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/&lt;@&amp;(\d+)&gt;/g, (_, id) => `<span class="dc-mention">@${esc(lookups.role?.(id) || 'cargo')}</span>`)
    .replace(/&lt;@!?(\d+)&gt;/g, () => '<span class="dc-mention">@usuário</span>')
    .replace(/&lt;#(\d+)&gt;/g, (_, id) => `<span class="dc-mention">#${esc(lookups.channel?.(id) || 'canal')}</span>`)
    .replace(/&lt;a?:(\w+):(\d+)&gt;/g, (_, name, id) => `<img src="https://cdn.discordapp.com/emojis/${id}.webp?size=44" alt=":${name}:" style="width:20px;height:20px;vertical-align:-4px">`)
    .replace(/@(everyone|here)/g, '<span class="dc-mention">@$1</span>')
    .replace(/\{([\w.]+)\}/g, '<span class="dc-mention" title="variável">{$1}</span>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
}

const isUrl = (v) => /^https?:\/\/\S+$/i.test(v || '');

/** Renders a Discord-like preview of a payload. extraComponents: Raw html appended (buttons, selects...). */
export function renderPreview(payload, { botName = 'Bot', botAvatar = '', lookups = {}, extraComponents = '' } = {}) {
  const p = normalizePayload(payload);
  const md = (t) => raw(renderDiscordMarkdown(t, lookups));
  const embeds = p.embeds.map((e) => {
    const thumb = isUrl(e.thumbnail) ? e.thumbnail : null;
    const fields = e.fields.filter((f) => f.name || f.value);
    return html`<div class="dc-embed ${thumb ? 'has-thumb' : ''}" style="border-left-color:${/^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '#22c55e'}">
      ${e.author?.name ? html`<div class="dc-author">${isUrl(e.author.icon_url) ? html`<img src="${e.author.icon_url}" alt="">` : ''}<span>${e.author.name}</span></div>` : ''}
      ${e.title ? html`<div class="dc-title">${isUrl(e.url) ? html`<a href="${e.url}" target="_blank" rel="noopener">${md(e.title)}</a>` : md(e.title)}</div>` : ''}
      ${e.description ? html`<div class="dc-desc">${md(e.description)}</div>` : ''}
      ${fields.length ? html`<div class="dc-fields">${fields.map((f) => html`<div class="dc-field ${f.inline ? 'inline' : ''}"><div class="fn">${md(f.name)}</div><div class="fv">${md(f.value)}</div></div>`)}</div>` : ''}
      ${isUrl(e.image) ? html`<img class="dc-image" src="${e.image}" alt="">` : ''}
      ${thumb ? html`<img class="dc-thumb" src="${thumb}" alt="">` : ''}
      ${e.footer?.text || e.timestamp ? html`<div class="dc-footer">${isUrl(e.footer?.icon_url) ? html`<img src="${e.footer.icon_url}" alt="">` : ''}<span>${e.footer?.text || ''}${e.footer?.text && e.timestamp ? ' • ' : ''}${e.timestamp ? 'Hoje às 12:00' : ''}</span></div>` : ''}
    </div>`;
  });
  const buttons = p.buttons.filter((b) => b.label);
  const btnHtml = buttons.length ? html`<div class="dc-buttons">${buttons.map((b) => html`<span class="dc-btn link">${b.emoji ? html`<span>${md(b.emoji)}</span>` : ''}${b.label}</span>`)}</div>` : '';
  // Painel com botões: no Discord sai no formato novo, numa caixa só (texto, linha e botões dentro).
  if (p.embeds.length && (buttons.length || String(extraComponents || '').trim()) && !window.__classicLayout) {
    const first = p.embeds.find((e) => /^#[0-9a-f]{6}$/i.test(e.color));
    const parts = p.embeds.map((e, i) => {
      const thumb = isUrl(e.thumbnail) ? e.thumbnail : null;
      const fields = e.fields.filter((f) => f.name || f.value);
      return html`${i ? html`<div class="dc-sep"></div>` : ''}<div class="dc-box-head">
        <div style="min-width:0;flex:1;display:grid;gap:4px">
          ${e.author?.name ? html`<div class="dc-box-sub">${e.author.name}</div>` : ''}
          ${e.title ? html`<div class="dc-box-title ${window.__boxFull ? '' : 'sm'}">${md(e.title)}</div>` : ''}
          ${e.description ? html`<div class="dc-desc">${md(e.description)}</div>` : ''}
          ${fields.length ? html`<div class="dc-desc">${fields.map((f) => html`<div><strong>${md(f.name)}</strong><br>${md(f.value)}</div>`)}</div>` : ''}
        </div>${thumb ? html`<img class="dc-box-thumb" src="${thumb}" alt="">` : ''}</div>
        ${isUrl(e.image) ? html`<img class="dc-image" src="${e.image}" alt="">` : ''}`;
    });
    const foot = p.embeds.map((e) => e.footer?.text).filter(Boolean).pop();
    return html`<div class="discord"><div class="dc-msg">
      ${botAvatar ? html`<img class="dc-avatar" src="${botAvatar}" alt="">` : html`<div class="dc-avatar"></div>`}
      <div style="min-width:0;flex:1">
        <div class="dc-head"><span class="dc-name">${botName}</span><span class="dc-tag">App</span><span class="dc-time">Hoje às 12:00</span></div>
        ${p.content ? html`<div class="dc-content">${md(p.content)}</div>` : ''}
        <div class="dc-box" style="border-left-color:${first ? first.color : '#22c55e'}">
          ${parts}<div class="dc-sep"></div>${btnHtml}${raw(String(extraComponents || ''))}
          ${foot || p.embeds.some((e) => e.timestamp) ? html`<div class="dc-box-sub">${foot || ''}${foot && p.embeds.some((e) => e.timestamp) ? ' • ' : ''}${p.embeds.some((e) => e.timestamp) ? 'Hoje às 12:00' : ''}</div>` : ''}
        </div>
      </div></div></div>`;
  }
  return html`<div class="discord"><div class="dc-msg">
    ${botAvatar ? html`<img class="dc-avatar" src="${botAvatar}" alt="">` : html`<div class="dc-avatar"></div>`}
    <div style="min-width:0;flex:1">
      <div class="dc-head"><span class="dc-name">${botName}</span><span class="dc-tag">App</span><span class="dc-time">Hoje às 12:00</span></div>
      ${p.content ? html`<div class="dc-content">${md(p.content)}</div>` : ''}
      ${embeds}
      ${btnHtml}
      ${raw(String(extraComponents || ''))}
      ${!p.content && !embeds.length && !extraComponents ? html`<div class="subtle small">A prévia aparecerá aqui.</div>` : ''}
    </div></div></div>`;
}

// ───────────────────────────── Editor ─────────────────────────────

function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}

const input = (path, value, { placeholder = '', max = 256, type = 'text' } = {}) => html`<input class="input" data-path="${path}" value="${value || ''}" placeholder="${placeholder}" maxlength="${max}" type="${type}">`;
const area = (path, value, { placeholder = '', max = 4096, rows = 4 } = {}) => html`<textarea class="textarea" data-path="${path}" placeholder="${placeholder}" maxlength="${max}" rows="${rows}">${value || ''}</textarea>`;

/**
 * Visual message editor (content + up to 10 embeds + link buttons) with live preview.
 * opts: { value, showButtons, variables, botName, botAvatar, lookups, extraPreview: () => Raw, compact, emojis, onChange }
 */
export function createMessageEditor(opts = {}) {
  let model = normalizePayload(opts.value || { content: '', embeds: [blankEmbed()], buttons: [] });
  const variables = opts.variables || DEFAULT_VARIABLES;
  const showButtons = opts.showButtons !== false;
  let lastFocused = null;

  const root = el(html`<div class="editor-layout">
    <div class="editor-panel">
      <div class="field">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <label class="label">Conteúdo da mensagem</label>
          <div class="btn-group"><button type="button" class="btn btn-ghost btn-xs" data-act="emoji">😀 Emojis</button></div>
        </div>
        ${area('content', model.content, { placeholder: 'Texto acima do embed (opcional). Suporta **markdown**.', max: 2000, rows: 3 })}
        <div class="vars">${variables.map((v) => html`<span class="kbd" data-var="${v}" title="Clique para inserir">${v}</span>`)}</div>
      </div>
      <div data-embeds class="editor-panel"></div>
      <div class="btn-group"><button type="button" class="btn btn-ghost btn-sm" data-act="add-embed">${ic('plus')} Adicionar embed</button></div>
      ${showButtons ? html`<div class="embed-block" style="padding:14px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <strong>Botões de link</strong><button type="button" class="btn btn-ghost btn-xs" data-act="add-button">${ic('plus')} Botão</button></div>
        <div data-buttons class="editor-panel" style="gap:8px"></div></div>` : ''}
    </div>
    <div class="preview-sticky"><div class="label" style="margin-bottom:8px">Pré-visualização</div><div data-preview></div></div>
  </div>`);

  const preview = $('[data-preview]', root);
  const embedsBox = $('[data-embeds]', root);
  const buttonsBox = $('[data-buttons]', root);

  const updatePreview = () => {
    preview.innerHTML = String(renderPreview(model, { botName: opts.botName, botAvatar: opts.botAvatar, lookups: opts.lookups, extraComponents: opts.extraPreview?.() || '' }));
    opts.onChange?.(cleanPayload(model));
  };

  const renderEmbeds = () => {
    embedsBox.innerHTML = model.embeds.map((e, i) => String(html`<details class="embed-block" ${i === model.embeds.length - 1 ? 'open' : ''}>
      <summary><span class="bar" style="background:${e.color || '#22c55e'}"></span>Embed ${i + 1}<span class="subtle small truncate" style="max-width:200px">${e.title ? `— ${e.title}` : ''}</span><span class="spacer"></span>
        <button type="button" class="btn btn-ghost btn-xs" data-act="dup-embed" data-i="${i}" title="Duplicar">${ic('copy')}</button>
        <button type="button" class="btn btn-danger btn-xs" data-act="del-embed" data-i="${i}" title="Remover">${ic('trash')}</button></summary>
      <div class="inner">
        <div class="form-grid">
          <div class="field"><label>Autor</label>${input(`embeds.${i}.author.name`, e.author?.name, { placeholder: 'Nome do autor' })}</div>
          <div class="field"><label>Ícone do autor (URL)</label>${input(`embeds.${i}.author.icon_url`, e.author?.icon_url, { placeholder: 'https://… ou {server.icon}', max: 2048 })}</div>
          <div class="field"><label>Título</label>${input(`embeds.${i}.title`, e.title, { placeholder: 'Título do embed' })}</div>
          <div class="field"><label>Link do título</label>${input(`embeds.${i}.url`, e.url, { placeholder: 'https://…', max: 2048 })}</div>
          <div class="field full"><label>Descrição</label>${area(`embeds.${i}.description`, e.description, { placeholder: 'Texto principal. Suporta markdown, menções e variáveis.', rows: 5 })}</div>
          <div class="field"><label>Cor</label><div class="input-color"><input type="color" data-path="embeds.${i}.color" value="${/^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '#22c55e'}">${input(`embeds.${i}.color`, e.color, { placeholder: '#22c55e', max: 7 })}</div></div>
          <div class="field"><label>Data/hora no rodapé</label><label class="toggle"><input type="checkbox" data-path="embeds.${i}.timestamp" ${e.timestamp ? 'checked' : ''}><span class="track"></span><span class="muted small">Exibir horário de envio</span></label></div>
          <div class="field"><label>Miniatura (URL)</label>${input(`embeds.${i}.thumbnail`, e.thumbnail, { placeholder: 'https://… ou {user.avatar}', max: 2048 })}</div>
          <div class="field"><label>Imagem (URL)</label>${input(`embeds.${i}.image`, e.image, { placeholder: 'https://…', max: 2048 })}</div>
          <div class="field"><label>Rodapé</label>${input(`embeds.${i}.footer.text`, e.footer?.text, { placeholder: 'Texto do rodapé', max: 2048 })}</div>
          <div class="field"><label>Ícone do rodapé (URL)</label>${input(`embeds.${i}.footer.icon_url`, e.footer?.icon_url, { placeholder: 'https://…', max: 2048 })}</div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span class="label">Campos (${e.fields.length}/${MAX_FIELDS})</span>
            <button type="button" class="btn btn-ghost btn-xs" data-act="add-field" data-i="${i}">${ic('plus')} Campo</button></div>
          <div class="editor-panel" style="gap:8px">${e.fields.map((f, j) => html`<div class="field-row">
            ${input(`embeds.${i}.fields.${j}.name`, f.name, { placeholder: 'Nome' })}
            ${input(`embeds.${i}.fields.${j}.value`, f.value, { placeholder: 'Valor', max: 1024 })}
            <label class="toggle" title="Em linha"><input type="checkbox" data-path="embeds.${i}.fields.${j}.inline" ${f.inline ? 'checked' : ''}><span class="track"></span></label>
            <button type="button" class="btn btn-danger btn-sm btn-icon" data-act="del-field" data-i="${i}" data-j="${j}">${ic('x')}</button></div>`)}</div>
        </div>
      </div></details>`)).join('');
  };

  const renderButtons = () => {
    if (!buttonsBox) return;
    buttonsBox.innerHTML = model.buttons.length ? model.buttons.map((b, i) => String(html`<div class="button-row">
      ${input(`buttons.${i}.label`, b.label, { placeholder: 'Texto', max: 80 })}
      ${input(`buttons.${i}.url`, b.url, { placeholder: 'https://…', max: 2048 })}
      ${input(`buttons.${i}.emoji`, b.emoji, { placeholder: 'Emoji', max: 64 })}
      <button type="button" class="btn btn-danger btn-sm btn-icon" data-act="del-button" data-i="${i}">${ic('x')}</button></div>`)).join('') : '<div class="subtle small">Nenhum botão. Botões de link abrem sites externos.</div>';
  };

  const rerender = () => { renderEmbeds(); renderButtons(); updatePreview(); };

  root.addEventListener('focusin', (e) => { if (e.target.matches('input[type=text], input:not([type]), textarea')) lastFocused = e.target; });
  root.addEventListener('input', (e) => {
    const path = e.target.dataset.path;
    if (!path) return;
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setPath(model, path, value);
    if (path.endsWith('.color')) {
      $$(`[data-path="${path}"]`, root).forEach((n) => { if (n !== e.target && /^#[0-9a-f]{6}$/i.test(value)) n.value = value; });
      const i = Number(path.split('.')[1]);
      const bar = $$('.embed-block > summary .bar', embedsBox)[i];
      if (bar && /^#[0-9a-f]{6}$/i.test(value)) bar.style.background = value;
    }
    updatePreview();
  });
  root.addEventListener('change', (e) => { if (e.target.type === 'checkbox' && e.target.dataset.path) { setPath(model, e.target.dataset.path, e.target.checked); updatePreview(); } });

  const insertAtCursor = (text) => {
    const target = lastFocused && root.contains(lastFocused) ? lastFocused : $('[data-path="content"]', root);
    const start = target.selectionStart ?? target.value.length;
    target.value = target.value.slice(0, start) + text + target.value.slice(target.selectionEnd ?? start);
    target.focus();
    target.selectionStart = target.selectionEnd = start + text.length;
    target.dispatchEvent(new Event('input', { bubbles: true }));
  };

  root.addEventListener('click', (e) => {
    const v = e.target.closest('[data-var]');
    if (v) return insertAtCursor(v.dataset.var);
    const btn = e.target.closest('[data-act]');
    if (!btn) return null;
    e.preventDefault();
    const i = Number(btn.dataset.i);
    switch (btn.dataset.act) {
      case 'add-embed': if (model.embeds.length < MAX_EMBEDS) model.embeds.push(blankEmbed()); break;
      case 'dup-embed': if (model.embeds.length < MAX_EMBEDS) model.embeds.splice(i + 1, 0, clone(model.embeds[i])); break;
      case 'del-embed': model.embeds.splice(i, 1); break;
      case 'add-field': if (model.embeds[i].fields.length < MAX_FIELDS) model.embeds[i].fields.push({ name: '', value: '', inline: false }); break;
      case 'del-field': model.embeds[i].fields.splice(Number(btn.dataset.j), 1); break;
      case 'add-button': if (model.buttons.length < MAX_BUTTONS) model.buttons.push({ label: '', url: '', emoji: '' }); break;
      case 'del-button': model.buttons.splice(i, 1); break;
      case 'emoji': return openEmojiMenu(btn);
      default: return null;
    }
    // keep open state of the embed being edited
    const openIdx = $$('.embed-block', embedsBox).map((d, k) => (d.open ? k : -1)).filter((k) => k >= 0);
    rerender();
    $$('.embed-block', embedsBox).forEach((d, k) => { if (openIdx.includes(k)) d.open = true; });
    return null;
  });

  async function openEmojiMenu(anchor) {
    $('.emoji-menu', root)?.remove();
    const custom = opts.emojis ? await opts.emojis().catch(() => []) : [];
    const menu = el(html`<div class="picker-menu emoji-menu" style="position:absolute;max-width:340px;left:auto;right:0">
      ${custom.length ? html`<div class="picker-group">Servidor</div><div style="display:flex;flex-wrap:wrap;gap:4px;padding:4px">${custom.map((em) => html`<button type="button" class="btn btn-ghost btn-xs" data-emoji="${em.code}" title=":${em.name}:"><img src="${em.url}" alt="" style="width:20px;height:20px"></button>`)}</div>` : ''}
      <div class="picker-group">Comuns</div><div style="display:flex;flex-wrap:wrap;gap:4px;padding:4px">${COMMON_EMOJIS.map((em) => html`<button type="button" class="btn btn-ghost btn-xs" data-emoji="${em}">${em}</button>`)}</div></div>`);
    anchor.parentElement.style.position = 'relative';
    anchor.parentElement.appendChild(menu);
    const close = (ev) => { if (!menu.contains(ev.target) && ev.target !== anchor) { menu.remove(); document.removeEventListener('mousedown', close); } };
    setTimeout(() => document.addEventListener('mousedown', close));
    menu.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-emoji]');
      if (b) { insertAtCursor(b.dataset.emoji); menu.remove(); document.removeEventListener('mousedown', close); }
    });
  }

  rerender();
  return {
    el: root,
    getValue: () => cleanPayload(model),
    setValue: (v) => { model = normalizePayload(v); rerender(); },
    refreshPreview: updatePreview,
  };
}

/** Builds lookups for mention previews from guild channels/roles. */
export function makeLookups(channels = [], roles = []) {
  const ch = Object.fromEntries(channels.map((c) => [c.id, c.name]));
  const rl = Object.fromEntries(roles.map((r) => [r.id, r.name]));
  return { channel: (id) => ch[id], role: (id) => rl[id] };
}
