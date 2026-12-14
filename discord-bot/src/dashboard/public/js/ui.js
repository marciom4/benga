import { icon } from './icons.js';

// ───────────────────────────── Safe HTML ─────────────────────────────
// Every interpolated value is HTML-escaped unless it is a Raw (produced by html`` or raw()).
class Raw {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = (s) => new Raw(String(s ?? ''));
export const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const part = (v) => {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
};

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += part(v) + strings[i + 1]; });
  return new Raw(out);
}

export const ic = (name, cls) => raw(icon(name, cls));

export function el(markup) {
  const t = document.createElement('template');
  t.innerHTML = String(markup).trim();
  return t.content.firstElementChild;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ───────────────────────────── Formatting ─────────────────────────────
const dtf = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const fmtDate = (ms) => (ms ? dtf.format(new Date(Number(ms))) : '—');
export const fmtNumber = (n) => new Intl.NumberFormat('pt-BR').format(Number(n) || 0);

export function fmtRelative(ms) {
  if (!ms) return '—';
  const diff = Number(ms) - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  const units = [['day', 86_400_000], ['hour', 3_600_000], ['minute', 60_000], ['second', 1000]];
  for (const [unit, size] of units) {
    if (abs >= size || unit === 'second') return rtf.format(Math.round(diff / size), unit);
  }
  return '—';
}

export function fmtDuration(ms) {
  if (!ms) return '—';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400); const h = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}min`;
  if (m) return `${m}min`;
  return `${s}s`;
}

export function debounce(fn, ms = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

export function avatar(url, name, cls = 'avatar') {
  if (url) return html`<img class="${cls}" src="${url}" alt="" loading="lazy">`;
  const initials = String(name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return html`<div class="${cls} avatar-fallback">${initials}</div>`;
}

// ───────────────────────────── Toasts ─────────────────────────────
const toastRoot = () => document.getElementById('toasts') || document.body.appendChild(el('<div id="toasts" class="toasts"></div>'));
const TOAST_ICON = { success: '✓', error: '!', info: 'i', warning: '!' };

export function toast(type, title, message = '', timeout = 4500) {
  const node = el(html`<div class="toast ${type}" role="status"><div class="ti">${TOAST_ICON[type] || 'i'}</div><div><strong>${title}</strong>${message ? html`<div class="muted small">${message}</div>` : ''}</div></div>`);
  toastRoot().appendChild(node);
  const close = () => { node.classList.add('out'); setTimeout(() => node.remove(), 260); };
  setTimeout(close, timeout);
  node.addEventListener('click', close);
}
export const notify = {
  success: (t, m) => toast('success', t, m),
  error: (t, m) => toast('error', t, m, 7000),
  info: (t, m) => toast('info', t, m),
  warning: (t, m) => toast('warning', t, m),
};

/** Runs an async action showing a spinner on the button and a toast on error. */
export async function withLoading(button, fn, { success } = {}) {
  if (button) { button.classList.add('loading'); button.disabled = true; }
  try {
    const result = await fn();
    if (success) notify.success(success);
    return result;
  } catch (err) {
    notify.error('Não foi possível concluir', err.message);
    return undefined;
  } finally {
    if (button) { button.classList.remove('loading'); button.disabled = false; }
  }
}

// ───────────────────────────── Modals ─────────────────────────────
export function modal({ title, body, size = '', actions = [], onClose } = {}) {
  const node = el(html`<div class="modal-backdrop"><div class="modal ${size}" role="dialog" aria-modal="true">
    <div class="modal-head"><h3>${title}</h3><button class="close-x" data-close aria-label="Fechar">×</button></div>
    <div class="modal-body">${body instanceof Raw ? body : raw(body || '')}</div>
    ${actions.length ? html`<div class="modal-foot"></div>` : ''}
  </div></div>`);
  const close = () => {
    node.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  node.addEventListener('mousedown', (e) => { if (e.target === node) close(); });
  $('[data-close]', node).addEventListener('click', close);
  const foot = $('.modal-foot', node);
  for (const a of actions) {
    const btn = el(html`<button class="btn ${a.class || 'btn-ghost'}">${a.label}</button>`);
    btn.addEventListener('click', () => (a.onClick ? a.onClick({ close, button: btn, root: node }) : close()));
    foot.appendChild(btn);
  }
  document.body.appendChild(node);
  setTimeout(() => $('input, textarea, select', node)?.focus(), 50);
  return { root: node, body: $('.modal-body', node), close };
}

export function confirmDialog({ title = 'Confirmar', message, confirmLabel = 'Confirmar', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    modal({
      title,
      body: html`<p class="muted" style="margin:0">${message}</p>`,
      onClose: () => finish(false),
      actions: [
        { label: 'Cancelar', class: 'btn-ghost', onClick: ({ close }) => { finish(false); close(); } },
        { label: confirmLabel, class: danger ? 'btn-danger' : 'btn-primary', onClick: ({ close }) => { finish(true); close(); } },
      ],
    });
  });
}

/** Prompts for a text value (e.g. a reason). Resolves null when cancelled. */
export function promptDialog({ title, label, placeholder = '', confirmLabel = 'Confirmar', multiline = true, required = false, danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const m = modal({
      title,
      body: html`<div class="field"><label>${label}</label>${multiline ? html`<textarea class="textarea" maxlength="500" placeholder="${placeholder}"></textarea>` : html`<input class="input" maxlength="500" placeholder="${placeholder}">`}</div>`,
      onClose: () => finish(null),
      actions: [
        { label: 'Cancelar', onClick: ({ close }) => { finish(null); close(); } },
        {
          label: confirmLabel,
          class: danger ? 'btn-danger' : 'btn-primary',
          onClick: ({ close, root }) => {
            const v = $('textarea, input', root).value.trim();
            if (required && !v) return notify.warning('Campo obrigatório');
            finish(v);
            return close();
          },
        },
      ],
    });
    return m;
  });
}

// ───────────────────────────── Form controls ─────────────────────────────
export const toggle = (name, checked, attrs = '') => html`<label class="toggle"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''} ${raw(attrs)}><span class="track"></span></label>`;

export function toggleRow(name, checked, title, description = '') {
  return html`<div class="toggle-row"><div><div class="t">${title}</div>${description ? html`<div class="d">${description}</div>` : ''}</div>${toggle(name, checked)}</div>`;
}

/**
 * Searchable single/multi picker.
 * options: [{ id, label, color?, group?, disabled?, prefix? }]
 */
export function createPicker({ options, value, multiple = false, placeholder = 'Selecionar...', allowEmpty = true, onChange } = {}) {
  let selected = multiple ? [...(value || [])] : (value || null);
  const root = el('<div class="picker"><div class="picker-box" tabindex="0"></div></div>');
  const box = $('.picker-box', root);
  let menu = null;
  const byId = (id) => options.find((o) => o.id === id);

  const chipFor = (id) => {
    const o = byId(id);
    return html`<span class="chip">${o?.color ? html`<span class="dot" style="background:${o.color}"></span>` : ''}<span class="truncate">${o ? `${o.prefix || ''}${o.label}` : `ID ${id}`}</span>${multiple ? html`<button type="button" data-remove="${id}" aria-label="Remover">×</button>` : ''}</span>`;
  };
  const render = () => {
    const vals = multiple ? selected : (selected ? [selected] : []);
    box.innerHTML = vals.length ? vals.map((id) => chipFor(id)).join('') : String(html`<span class="picker-placeholder">${placeholder}</span>`);
  };
  const emit = () => { render(); onChange?.(api.getValue()); };

  const closeMenu = () => {
    menu?.remove();
    menu = null;
    root.classList.remove('open');
    document.removeEventListener('mousedown', outside);
  };
  const outside = (e) => { if (!root.contains(e.target)) closeMenu(); };

  const renderOptions = (filter = '') => {
    const list = $('.opts', menu);
    const f = filter.toLowerCase();
    let lastGroup = null;
    const parts = [];
    if (!multiple && allowEmpty) parts.push(html`<div class="picker-option" data-id=""><span class="subtle">Nenhum</span></div>`);
    for (const o of options) {
      if (f && !o.label.toLowerCase().includes(f) && o.id !== filter) continue;
      if (o.group && o.group !== lastGroup) { parts.push(html`<div class="picker-group">${o.group}</div>`); lastGroup = o.group; }
      const isSel = multiple ? selected.includes(o.id) : selected === o.id;
      parts.push(html`<div class="picker-option ${isSel ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}" data-id="${o.id}">${o.color ? html`<span class="chip" style="padding:0;background:none"><span class="dot" style="background:${o.color}"></span></span>` : ''}<span class="truncate">${o.prefix || ''}${o.label}</span>${o.hint ? html`<span class="subtle small" style="margin-left:auto">${o.hint}</span>` : ''}</div>`);
    }
    list.innerHTML = parts.length ? parts.join('') : '<div class="picker-option disabled">Nada encontrado</div>';
  };

  const openMenu = () => {
    if (menu) return closeMenu();
    menu = el('<div class="picker-menu"><input class="input" placeholder="Pesquisar..."><div class="opts"></div></div>');
    root.appendChild(menu);
    root.classList.add('open');
    renderOptions();
    const search = $('input', menu);
    search.addEventListener('input', () => renderOptions(search.value));
    search.focus();
    menu.addEventListener('click', (e) => {
      const opt = e.target.closest('.picker-option');
      if (!opt || opt.classList.contains('disabled')) return;
      const id = opt.dataset.id;
      if (multiple) {
        selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
        renderOptions(search.value);
        emit();
      } else {
        selected = id || null;
        emit();
        closeMenu();
      }
    });
    setTimeout(() => document.addEventListener('mousedown', outside));
    return null;
  };

  box.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      selected = selected.filter((x) => x !== rm.dataset.remove);
      emit();
      return;
    }
    openMenu();
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMenu(); } });

  const api = {
    el: root,
    getValue: () => (multiple ? [...selected] : selected),
    setValue: (v) => { selected = multiple ? [...(v || [])] : (v || null); render(); },
    setOptions: (opts) => { options = opts; render(); },
  };
  render();
  return api;
}

// Discord channel type numbers
const TEXT_TYPES = [0, 5, 2, 15];
export function channelOptions(channels, { kind = 'text' } = {}) {
  const categories = Object.fromEntries(channels.filter((c) => c.kind === 'category').map((c) => [c.id, c.name]));
  const cats = channels.filter((c) => c.kind === 'category').map((c) => ({ id: c.id, label: c.name, prefix: '📁 ', group: 'Categorias' }));
  if (kind === 'category') return cats.map(({ group, ...c }) => c);
  if (kind === 'voice') return channels.filter((c) => c.type === 2 || c.type === 13).map((c) => ({ id: c.id, label: c.name, prefix: '🔊 ', group: categories[c.parentId] || 'Sem categoria' }));
  const texts = channels
    .filter((c) => c.kind === 'text' && TEXT_TYPES.includes(c.type))
    .map((c) => ({ id: c.id, label: c.name, prefix: c.type === 2 ? '🔊 ' : '# ', group: categories[c.parentId] || 'Sem categoria', hint: c.canSend ? '' : 'sem permissão', parentPos: c.parentId }));
  return kind === 'any' ? [...cats, ...texts] : texts;
}

export function roleOptions(roles, { manageableOnly = false } = {}) {
  return roles.map((r) => ({ id: r.id, label: r.name, color: r.color === '#000000' ? '#99aab5' : r.color, disabled: manageableOnly && !r.manageable, hint: manageableOnly && !r.manageable ? 'acima do bot' : '' }));
}

/** Simple pagination footer. */
export function pager({ page, pages, total }, onPage) {
  const node = el(html`<div class="pager"><span>${fmtNumber(total)} registro(s)</span><div class="btn-group">
    <button class="btn btn-ghost btn-xs" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Anterior</button>
    <span>Página ${page} de ${pages}</span>
    <button class="btn btn-ghost btn-xs" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>Próxima</button></div></div>`);
  node.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) onPage(Number(b.dataset.p)); });
  return node;
}

export const emptyState = (text, iconName = 'inbox') => html`<div class="empty">${ic(iconName)}<div>${text}</div></div>`;
export const loadingState = () => html`<div class="center"><div class="spinner"></div></div>`;

export const STATUS_BADGE = {
  open: ['success', 'Aberto'], closed: ['', 'Fechado'],
  pending: ['warning', 'Pendente'], received: ['info', 'Recebido'], approved: ['success', 'Aprovado'], rejected: ['danger', 'Reprovado'],
  sent: ['success', 'Enviado'], partial: ['warning', 'Parcial'], failed: ['danger', 'Falhou'], scheduled: ['info', 'Agendado'],
  sending: ['info', 'Enviando'], done: ['success', 'Concluído'], cancelled: ['', 'Cancelado'], active: ['warning', 'Ausente'], ended: ['success', 'Encerrada'], running: ['info', 'Em andamento'],
};
export const statusBadge = (s) => { const [c, l] = STATUS_BADGE[s] || ['', s]; return html`<span class="badge ${c}">${l}</span>`; };

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); notify.success('Copiado!'); } catch { notify.error('Não foi possível copiar'); }
}
