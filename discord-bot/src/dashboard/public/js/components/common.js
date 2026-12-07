import { createPicker, channelOptions, roleOptions, html, ic, el } from '../ui.js';
import { createMessageEditor, makeLookups } from './embedEditor.js';

export const bot = () => ({ botName: (window.__bot?.tag || 'Bot').replace(/#0$/, ''), botAvatar: window.__bot?.avatar || '' });

/** Creates a message editor wired with guild lookups (mentions preview), emojis and bot identity. */
export async function editorFor(ctx, value, extra = {}) {
  const [channels, roles] = await Promise.all([ctx.channels(), ctx.roles()]);
  return createMessageEditor({ value, lookups: makeLookups(channels, roles), emojis: ctx.emojis, ...bot(), ...extra });
}

export async function channelPicker(ctx, value, { multiple = false, kind = 'text', placeholder, onChange } = {}) {
  const channels = await ctx.channels();
  return createPicker({ options: channelOptions(channels, { kind }), value, multiple, placeholder: placeholder || (kind === 'category' ? 'Selecione uma categoria' : 'Selecione um canal'), onChange });
}

export async function rolePicker(ctx, value, { multiple = true, manageableOnly = false, placeholder, onChange } = {}) {
  const roles = await ctx.roles();
  return createPicker({ options: roleOptions(roles, { manageableOnly }), value, multiple, placeholder: placeholder || 'Selecione cargos', onChange });
}

/** Mounts a picker into a container selected inside root. */
export const mount = (root, selector, picker) => { root.querySelector(selector).replaceWith(picker.el); return picker; };

/** Header used at the top of pages. */
export const pageHead = (title, description, actions = '') => html`<div class="page-head"><div><h2>${title}</h2>${description ? html`<p>${description}</p>` : ''}</div><div class="btn-group">${actions}</div></div>`;

/** Simple tab system: tabs = [{ id, label }]. Returns { el, onChange } */
export function tabs(list, active, onChange) {
  const node = el(html`<div class="tabs">${list.map((t) => html`<button class="tab ${t.id === active ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`)}</div>`);
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    node.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
    onChange(b.dataset.tab);
  });
  return node;
}

export const moduleDisabledNotice = (ctx, feature, label) => (ctx.guild.features?.[feature] === false
  ? html`<div class="callout warning" style="margin-bottom:18px">${ic('zap')} O módulo <strong>${label}</strong> está desativado. Ative-o em <a href="/dashboard/${ctx.guildId}/settings" data-link>Configurações → Módulos</a> para que funcione no Discord.</div>`
  : '');

/** Member search input that resolves to a user ID. */
export function memberSearch(ctx, { placeholder = 'Buscar membro por nome ou ID', onSelect } = {}) {
  const node = el(html`<div class="picker"><input class="input" placeholder="${placeholder}" autocomplete="off"><div class="picker-menu hidden"></div><input type="hidden" data-user-id></div>`);
  const input = node.querySelector('input.input');
  const menu = node.querySelector('.picker-menu');
  const hidden = node.querySelector('[data-user-id]');
  let timer;
  input.addEventListener('input', () => {
    hidden.value = /^\d{15,25}$/.test(input.value.trim()) ? input.value.trim() : '';
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { menu.classList.add('hidden'); return; }
    timer = setTimeout(async () => {
      try {
        const list = await ctx.api.get(`${ctx.base}/members?q=${encodeURIComponent(q)}`);
        menu.innerHTML = list.length ? list.map((m) => String(html`<div class="picker-option" data-id="${m.id}" data-name="${m.username}"><img class="avatar" style="width:24px;height:24px" src="${m.avatar}" alt=""><span>${m.displayName}</span><span class="subtle small">@${m.username}</span></div>`)).join('') : '<div class="picker-option disabled">Nenhum membro encontrado</div>';
        menu.classList.remove('hidden');
      } catch { menu.classList.add('hidden'); }
    }, 300);
  });
  menu.addEventListener('click', (e) => {
    const o = e.target.closest('[data-id]');
    if (!o) return;
    hidden.value = o.dataset.id;
    input.value = `${o.dataset.name} (${o.dataset.id})`;
    menu.classList.add('hidden');
    onSelect?.(o.dataset.id);
  });
  document.addEventListener('mousedown', (e) => { if (!node.contains(e.target)) menu.classList.add('hidden'); });
  return { el: node, getValue: () => hidden.value || null, clear: () => { hidden.value = ''; input.value = ''; } };
}
