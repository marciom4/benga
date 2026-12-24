import { api, setCsrf } from './api.js';
import { html, raw, ic, el, $, $$, esc, avatar, notify, loadingState, fmtNumber, modal } from './ui.js';
import { addHelpButton } from './components/tutorials.js';
import { mountBell } from './components/bell.js';

const PAGES = {
  servers: { title: 'Servidores', load: () => import('./pages/servers.js') },
  status: { title: 'Status do bot', load: () => import('./pages/status.js') },
  system: { title: 'Segurança do sistema', load: () => import('./pages/system.js') },
  'bot-servers': { title: 'Servidores do bot', load: () => import('./pages/botServers.js') },
  bots: { title: 'Bots conectados', load: () => import('./pages/bots.js') },
  clients: { title: 'Clientes', load: () => import('./pages/clients.js') },
  'sales-page': { title: 'Página de vendas', load: () => import('./pages/salespage.js') },
  central: { title: 'Central DRN', icon: 'grid', load: () => import('./pages/central.js') },
  'central-sales': { title: 'Vendas e clientes', icon: 'cart', load: () => import('./pages/centralSales.js') },
  'central-finance': { title: 'Financeiro', icon: 'dollar', load: () => import('./pages/centralFinance.js') },
  'central-tasks': { title: 'Pedidos e tarefas', icon: 'checklist', load: () => import('./pages/centralTasks.js') },
  'central-projects': { title: 'Projetos', icon: 'layers', load: () => import('./pages/centralProjects.js') },
  prefs: { title: 'Configurações', icon: 'settings', load: () => import('./pages/prefs.js') },
  chatbots: { title: 'Bots de atendimento', icon: 'message', load: () => import('./pages/chatbots.js') },
  chatbot: { title: 'Bot de atendimento', icon: 'message', load: () => import('./pages/chatbot.js') },
  'central-support': { title: 'Tickets de suporte', icon: 'inbox', load: () => import('./pages/centralSupport.js') },
  'central-deliveries': { title: 'Bots entregues', icon: 'truck', load: () => import('./pages/centralDeliveries.js') },
  'central-notifications': { title: 'Avisos', icon: 'bell', load: () => import('./pages/centralNotifications.js') },
  portal: { title: 'Minha conta', load: () => import('./pages/portal.js') },
  overview: { title: 'Visão geral', module: 'overview', icon: 'grid', load: () => import('./pages/overview.js') },
  settings: { title: 'Configurações', module: 'settings', icon: 'settings', load: () => import('./pages/settings.js') },
  tickets: { title: 'Tickets', module: 'tickets', icon: 'ticket', load: () => import('./pages/tickets.js') },
  registration: { title: 'Registro', module: 'registration', icon: 'clipboard', load: () => import('./pages/registration.js') },
  forms: { title: 'Formulários', module: 'forms', icon: 'file', load: () => import('./pages/forms.js') },
  set: { title: 'Set', module: 'forms', icon: 'idcard', load: () => import('./pages/sets.js') },
  suggestions: { title: 'Sugestões', module: 'suggestions', icon: 'bulb', load: () => import('./pages/suggestions.js') },
  moderation: { title: 'Moderação', module: 'moderation', icon: 'hammer', load: () => import('./pages/moderation.js') },
  levels: { title: 'Níveis', module: 'levels', icon: 'trophy', load: () => import('./pages/levels.js') },
  giveaways: { title: 'Sorteios', module: 'giveaways', icon: 'gift', load: () => import('./pages/giveaways.js') },
  whitelist: { title: 'Whitelist', module: 'whitelist', icon: 'checklist', load: () => import('./pages/whitelist.js') },
  fivem: { title: 'FiveM (cidade)', module: 'fivem', icon: 'map', load: () => import('./pages/fivem.js') },
  farm: { title: 'Farm', module: 'farm', icon: 'sprout', load: () => import('./pages/farm.js') },
  actions: { title: 'Ações', module: 'actions', icon: 'sword', load: () => import('./pages/actions.js') },
  chest: { title: 'Baú', module: 'chest', icon: 'box', load: () => import('./pages/chest.js') },
  sales: { title: 'Vendas da facção', module: 'sales', icon: 'dollar', load: () => import('./pages/sales.js') },
  store: { title: 'Loja', module: 'store', icon: 'cart', load: () => import('./pages/store.js') },
  polls: { title: 'Enquetes', module: 'polls', icon: 'list', load: () => import('./pages/polls.js') },
  events: { title: 'Eventos', module: 'events', icon: 'calendar', load: () => import('./pages/events.js') },
  teams: { title: 'Equipes e bate-ponto', module: 'teams', icon: 'clock', load: () => import('./pages/teams.js') },
  reviews: { title: 'Avaliações', module: 'reviews', icon: 'star', load: () => import('./pages/reviews.js') },
  reports: { title: 'Relatórios', module: 'reports', icon: 'activity', load: () => import('./pages/reports.js') },
  voice: { title: 'Voz e contadores', module: 'voice', icon: 'mic', load: () => import('./pages/voice.js') },
  activity: { title: 'Atividade e convites', module: 'activity', icon: 'activity', load: () => import('./pages/activity.js') },
  'custom-commands': { title: 'Comandos personalizados', module: 'customCommands', icon: 'terminal', load: () => import('./pages/customCommands.js') },
  notifications: { title: 'Notificações', module: 'notifications', icon: 'bell', load: () => import('./pages/notifications.js') },
  community: { title: 'Comunidade', module: 'community', icon: 'heart', load: () => import('./pages/community.js') },
  backups: { title: 'Backup do servidor', module: 'backups', icon: 'archive', load: () => import('./pages/backups.js') },
  protection: { title: 'Proteção', module: 'protection', icon: 'shield', load: () => import('./pages/protection.js') },
  roles: { title: 'Cargos', module: 'roles', icon: 'tag', load: () => import('./pages/roles.js') },
  messages: { title: 'Central de mensagens', module: 'messages', icon: 'message', load: () => import('./pages/messages.js') },
  ai: { title: 'Inteligência artificial', module: 'ai', icon: 'sparkles', load: () => import('./pages/ai.js') },
  'auto-messages': { title: 'Mensagens automáticas', module: 'messages', icon: 'clock', load: () => import('./pages/autoMessages.js') },
  announcements: { title: 'Anúncios', module: 'announcements', icon: 'megaphone', load: () => import('./pages/announcements.js') },
  logs: { title: 'Logs', module: 'logs', icon: 'list', load: () => import('./pages/logs.js') },
  audit: { title: 'Auditoria', module: 'audit', icon: 'history', load: () => import('./pages/audit.js') },
  permissions: { title: 'Permissões do painel', module: 'permissions', icon: 'key', load: () => import('./pages/permissions.js') },
};

const NAV = [
  ['Início', 'grid', ['overview', 'activity', 'reports', 'settings']],
  ['Atendimento', 'headset', ['tickets', 'store', 'reviews', 'suggestions']],
  ['Membros e cargos', 'users', ['registration', 'set', 'forms', 'roles', 'teams']],
  ['Segurança', 'shield', ['moderation', 'protection', 'backups']],
  ['Engajamento', 'trophy', ['levels', 'giveaways', 'polls', 'events', 'community', 'voice']],
  ['Cidade (FiveM)', 'map', ['whitelist', 'fivem', 'actions']],
  ['Facção', 'box', ['farm', 'chest', 'sales']],
  ['Comunicação', 'megaphone', ['messages', 'announcements', 'auto-messages', 'notifications']],
  ['Automação e IA', 'sparkles', ['ai', 'custom-commands']],
  ['Administração', 'key', ['logs', 'audit', 'permissions']],
];
const NAV_KEY = 'drn:nav-open';
const openGroups = () => { try { return new Set(JSON.parse(localStorage.getItem(NAV_KEY) || '["Início"]')); } catch { return new Set(); } };
const saveOpen = (set) => { try { localStorage.setItem(NAV_KEY, JSON.stringify([...set])); } catch { /* ignore */ } };

const state = {
  me: null,
  guild: null,
  cache: {},
  cleanups: [],
  socket: null,
  botStatus: null,
};

// ───────────────────────────── Shell ─────────────────────────────

function renderShell() {
  const { user, isOwner, isClient, brandName } = state.me;
  document.title = `${brandName} — Painel`;
  document.getElementById('app').innerHTML = String(html`
    <div class="app" id="shell">
      <aside class="sidebar">
        <a class="brand" href="/dashboard" data-link>
          <img class="brand-logo" src="/img/logo.svg" alt="" width="36" height="36">
          <div class="brand-text"><div class="brand-name">${brandName}</div><div class="brand-sub">${isClient ? 'Área do cliente' : 'Painel de controle'}</div></div>
        </a>
        <div id="guild-switch"></div>
        <nav class="nav" id="nav"></nav>
        <div class="sidebar-footer">
          <div class="user-card">
            ${avatar(user.avatarUrl, user.username)}
            <div class="info"><strong class="truncate">${user.global_name || user.username}</strong><span class="subtle small">${isClient ? 'Cliente' : state.me.isAdminLogin ? 'Dono (login com senha)' : '@'}${isClient || state.me.isAdminLogin ? '' : user.username}</span></div>
            <button class="btn btn-ghost btn-sm btn-icon" id="logout" title="Sair">${ic('logout')}</button>
          </div>
          <a class="sidebar-legal" href="/privacidade" target="_blank" rel="noopener">Política de privacidade</a>
        </div>
      </aside>
      <div class="backdrop" id="backdrop"></div>
      <div class="main">
        <header class="topbar">
          <button class="btn btn-ghost btn-sm btn-icon menu-toggle" id="menu-toggle" aria-label="Menu">${ic('menu')}</button>
          <div><div class="crumb" id="crumb"></div><h1 id="page-title">Painel</h1></div>
          <div class="spacer"></div>
          <button class="topbar-search" id="open-palette" type="button" title="Busca rápida (Ctrl+K)">${ic('search')}<span>Buscar página</span><kbd class="kbd">Ctrl K</kbd></button>
          <button class="btn btn-primary btn-sm install-app" id="install-app" type="button" title="Instalar o app">${ic('download')}<span>Instalar app</span></button>
          <a class="btn btn-ghost btn-sm gear-btn" href="/dashboard/preferencias" data-link title="Configurações: tema e contas conectadas">${ic('settings')}</a>
          ${isOwner ? html`<span id="bell-slot"></span><a class="btn btn-ghost btn-sm" href="/dashboard/system" data-link title="Segurança">${ic('lock')}</a>` : ''}
          ${isClient ? '' : html`<a class="pill" href="/dashboard/status" data-link id="bot-pill"><span class="status-dot" id="bot-dot"></span><span class="lbl" id="bot-label">Conectando...</span></a>`}
        </header>
        <div id="version-banner"></div>
        <main class="content" id="content"></main>
      </div>
    </div>`);

  if (isOwner) mountBell($('#bell-slot'));
  $('#logout').addEventListener('click', async () => {
    let res = null;
    try { res = await api.post('/auth/logout'); } catch { /* ignore */ }
    window.location.href = res?.redirect || (state.me.isAdminLogin ? '/dono' : isClient ? '/cliente' : '/');
  });
  const shell = $('#shell');
  $('#open-palette').addEventListener('click', openPalette);
  $('#menu-toggle').addEventListener('click', () => shell.classList.toggle('nav-open'));
  $('#backdrop').addEventListener('click', () => shell.classList.remove('nav-open'));
  setupInstall();
}

// ---- App instalável (PWA) ----
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  document.getElementById('install-app')?.classList.add('show');
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  document.getElementById('install-app')?.classList.remove('show');
  notify('App instalado! Abra pelo ícone DRN.', 'success');
});

function setupInstall() {
  const btn = document.getElementById('install-app');
  if (!btn) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (standalone) return;
  if (installPrompt || ios) btn.classList.add('show');
  btn.addEventListener('click', async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice.catch(() => null);
      installPrompt = null;
      btn.classList.remove('show');
      return;
    }
    modal({
      title: 'Instalar o app',
      body: html`<ol class="steps-list">
        <li>Abra este site no <strong>Safari</strong> (no iPhone) ou no <strong>Chrome</strong> (no Android e no computador).</li>
        <li>iPhone: toque em <strong>Compartilhar</strong> (quadrado com seta) e depois em <strong>Adicionar à Tela de Início</strong>.</li>
        <li>Android: toque nos <strong>três pontinhos</strong> e depois em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
        <li>Pronto: o ícone <strong>DRN</strong> aparece na sua tela, e o app abre direto na Central.</li>
      </ol>`,
    });
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

const SPACES = {
  gestao: { label: 'Gestão', short: 'Gestão', icon: 'grid', site: null, desc: 'Vendas, dinheiro e tarefas de tudo.', groups: [
    ['Negócio', [['central', '/dashboard/central', 'grid', 'Visão geral'], ['central-sales', '/dashboard/central/sales', 'cart', 'Vendas e clientes'], ['central-finance', '/dashboard/central/finance', 'dollar', 'Financeiro']]],
    ['Organização', [['central-tasks', '/dashboard/central/tasks', 'checklist', 'Pedidos e tarefas'], ['central-projects', '/dashboard/central/projects', 'layers', 'Projetos'], ['central-notifications', '/dashboard/central/notifications', 'bell', 'Avisos']]],
  ] },
  bots: { label: 'DRN Bots', short: 'Bots', icon: 'bot', site: '/', desc: 'Bots do Discord e quem comprou.', groups: [
    ['Servidores', [['servers', '/dashboard', 'server', 'Meus servidores'], ['bot-servers', '/dashboard/bot-servers', 'layers', 'Todos os servidores'], ['status', '/dashboard/status', 'activity', 'Status do bot']]],
    ['Clientes', [['clients', '/dashboard/clients', 'users', 'Contas de clientes'], ['central-deliveries', '/dashboard/central/deliveries', 'truck', 'Bots entregues'], ['bots', '/dashboard/bots', 'bot', 'Bots conectados']]],
    ['Site', [['sales-page', '/dashboard/sales-page', 'globe', 'Página de planos']]],
  ] },
  suporte: { label: 'DRN Suporte', short: 'Suporte', icon: 'headset', site: '/suporte', desc: 'Tickets abertos pelo site.', groups: [
    ['Atendimento', [['central-support', '/dashboard/central/support', 'inbox', 'Tickets'], ['central-notifications', '/dashboard/central/notifications', 'bell', 'Avisos']]],
  ] },
  assistente: { label: 'DRN Assistente', short: 'Assistente', icon: 'message', site: '/assistente', desc: 'Chat no site, WhatsApp e Instagram.', groups: [
    ['Assistentes', [['chatbots', '/dashboard/chatbots', 'message', 'Bots de atendimento'], ['clients', '/dashboard/clients', 'users', 'Contas de clientes']]],
  ] },
};
/** Em que área está a página (se estiver em mais de uma, fica a última escolhida). */
function spaceOf(pageKey) {
  let saved = null;
  try { saved = localStorage.getItem('drn:space'); } catch { /* sem armazenamento */ }
  const has = (k) => SPACES[k]?.groups.some(([, items]) => items.some(([key]) => key === pageKey));
  if (saved && has(saved)) return saved;
  const found = Object.keys(SPACES).find(has);
  return found || (SPACES[saved] ? saved : 'bots');
}

function renderNav(pageKey) {
  const nav = $('#nav');
  const switcher = $('#guild-switch');
  if (!state.guild) {
    switcher.innerHTML = '';
    const link = (key, href, icon, label) => html`<a href="${href}" data-link class="${pageKey === key ? 'active' : ''}">${ic(icon)}<span>${label}</span></a>`;
    const section = (title, links) => html`<div class="nav-section open static"><div class="nav-title">${title}</div><div class="nav-items">${links}</div></div>`;
    if (state.me.isClient) {
      nav.innerHTML = String(section('Conta', html`${link('portal', '/dashboard', 'idcard', 'Minha conta')}${link('chatbots', '/dashboard/chatbots', 'message', 'Bots de atendimento')}`));
      return;
    }
    if (!state.me.isOwner) {
      nav.innerHTML = String(section('Início', html`${link('servers', '/dashboard', 'server', 'Servidores')}${link('status', '/dashboard/status', 'activity', 'Status do bot')}`));
      return;
    }
    // Dono: quatro áreas (Gestão, DRN Bots, DRN Suporte, DRN Assistente). Cada uma mostra só o que é dela.
    const space = spaceOf(pageKey);
    const sp = SPACES[space];
    nav.innerHTML = String(html`<div class="spaces" role="tablist" aria-label="Área">${Object.entries(SPACES).map(([k, v]) => html`<button type="button" role="tab" class="space ${k === space ? 'on' : ''}" data-space="${k}" aria-selected="${k === space ? 'true' : 'false'}">${ic(v.icon)}<span>${v.short}</span></button>`)}</div>
      <div class="space-head"><div><div class="space-name">${sp.label}</div><div class="space-desc">${sp.desc}</div></div>${sp.site ? html`<a class="space-site" href="${sp.site}" target="_blank" rel="noopener" title="Abrir o site ${sp.label}">${ic('external')}<span>Site</span></a>` : ''}</div>
      ${sp.groups.map(([title, items]) => section(title, html`${items.map(([key, href, icon, label]) => link(key, href, icon, label))}`))}
      ${section('Geral', html`${link('system', '/dashboard/system', 'lock', 'Segurança')}${link('prefs', '/dashboard/preferencias', 'settings', 'Configurações')}`)}`);
    nav.querySelectorAll('[data-space]').forEach((b) => b.addEventListener('click', () => {
      try { localStorage.setItem('drn:space', b.dataset.space); } catch { /* sem armazenamento */ }
      navigate(SPACES[b.dataset.space].groups[0][1][0][1]);
    }));
    return;
  }
  const g = state.guild;
  switcher.innerHTML = String(html`<a class="guild-switch" href="/dashboard" data-link title="Trocar de servidor">
    ${avatar(g.icon, g.name, 'avatar square')}<span class="name truncate">${g.name}</span>${ic('chevron')}</a>`);
  const opened = openGroups();
  const groups = NAV.map(([title, icon, keys]) => ({ title, icon, keys: keys.filter((k) => PAGES[k] && g.access.modules.includes(PAGES[k].module)) })).filter((gr) => gr.keys.length);
  nav.innerHTML = String(html`<div class="nav-search">${ic('search')}<input id="nav-filter" type="search" placeholder="Buscar no menu" autocomplete="off" aria-label="Buscar no menu"><kbd class="kbd" title="Atalho para buscar qualquer página">Ctrl K</kbd></div>
    ${groups.map((gr) => {
      const hasActive = gr.keys.includes(pageKey);
      const isOpen = hasActive || opened.has(gr.title) || groups.length <= 2;
      return html`<div class="nav-section ${isOpen ? 'open' : ''}" data-group="${gr.title}">
        <button class="nav-title" type="button" aria-expanded="${isOpen ? 'true' : 'false'}">${ic(gr.icon)}<span>${gr.title}</span><span class="nav-count">${gr.keys.length}</span>${ic('chevron', 'icon chev')}</button>
        <div class="nav-items">${gr.keys.map((k) => html`<a href="/dashboard/${g.id}/${k}" data-link data-key="${k}" class="${k === pageKey ? 'active' : ''}">${ic(PAGES[k].icon)}<span>${PAGES[k].title}</span>
          ${k === 'tickets' || k === 'registration' || k === 'suggestions' ? html`<span class="badge hidden" data-badge="${k}"></span>` : ''}</a>`)}</div></div>`;
    })}
    <div class="nav-empty hidden" id="nav-none">Nada encontrado.</div>`);
  nav.querySelectorAll('.nav-title').forEach((btn) => btn.addEventListener('click', () => {
    const sec = btn.closest('.nav-section');
    const open = !sec.classList.contains('open');
    sec.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    const set = openGroups();
    if (open) set.add(sec.dataset.group); else set.delete(sec.dataset.group);
    saveOpen(set);
  }));
  const filter = $('#nav-filter');
  filter.addEventListener('input', () => {
    const q = norm(filter.value);
    nav.classList.toggle('filtering', !!q);
    let any = false;
    nav.querySelectorAll('.nav-section').forEach((sec) => {
      let shown = 0;
      sec.querySelectorAll('a[data-key]').forEach((a) => {
        const hit = !q || norm(a.textContent).includes(q) || norm(sec.dataset.group).includes(q);
        a.classList.toggle('hidden', !hit);
        if (hit) shown += 1;
      });
      sec.classList.toggle('hidden', !shown);
      if (shown) any = true;
    });
    $('#nav-none').classList.toggle('hidden', any);
  });
  filter.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const a = nav.querySelector('a[data-key]:not(.hidden)'); if (a) { filter.value = ''; navigate(a.getAttribute('href')); } }
    if (e.key === 'Escape') { filter.value = ''; filter.dispatchEvent(new Event('input')); filter.blur(); }
  });
  nav.querySelector('a.active')?.scrollIntoView({ block: 'nearest' });
}

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// ───────────────────────────── Busca rápida (Ctrl+K) ─────────────────────────────

function paletteItems() {
  const items = [];
  const g = state.guild;
  if (g) {
    for (const [title, , keys] of NAV) {
      for (const k of keys) if (PAGES[k] && g.access.modules.includes(PAGES[k].module)) items.push({ label: PAGES[k].title, group: title, icon: PAGES[k].icon, href: `/dashboard/${g.id}/${k}` });
    }
  }
  if (state.me.isClient) items.push({ label: 'Minha conta', group: 'Conta', icon: 'idcard', href: '/dashboard' }, { label: 'Bots de atendimento', group: 'Conta', icon: 'message', href: '/dashboard/chatbots' });
  else {
    items.push({ label: 'Servidores', group: 'Geral', icon: 'server', href: '/dashboard' }, { label: 'Status do bot', group: 'Geral', icon: 'activity', href: '/dashboard/status' });
    if (state.me.isOwner) {
      items.push({ label: 'Central DRN', group: 'Central', icon: 'grid', href: '/dashboard/central' }, { label: 'Vendas e clientes', group: 'Central', icon: 'cart', href: '/dashboard/central/sales' },
        { label: 'Financeiro', group: 'Central', icon: 'dollar', href: '/dashboard/central/finance' }, { label: 'Pedidos e tarefas', group: 'Central', icon: 'checklist', href: '/dashboard/central/tasks' },
        { label: 'Projetos', group: 'Central', icon: 'layers', href: '/dashboard/central/projects' },
        { label: 'Bots de atendimento', group: 'Central', icon: 'message', href: '/dashboard/chatbots' },
        { label: 'Tickets de suporte', group: 'DRN Suporte', icon: 'inbox', href: '/dashboard/central/support' },
        { label: 'Bots entregues', group: 'Central', icon: 'truck', href: '/dashboard/central/deliveries' }, { label: 'Avisos', group: 'Central', icon: 'bell', href: '/dashboard/central/notifications' });
      items.push({ label: 'Servidores do bot', group: 'Dono', icon: 'layers', href: '/dashboard/bot-servers' }, { label: 'Bots conectados', group: 'Dono', icon: 'bot', href: '/dashboard/bots' },
        { label: 'Clientes', group: 'Dono', icon: 'users', href: '/dashboard/clients' }, { label: 'Página de vendas', group: 'Dono', icon: 'globe', href: '/dashboard/sales-page' },
        { label: 'Segurança', group: 'Dono', icon: 'lock', href: '/dashboard/system' });
    }
  }
  return items;
}

function openPalette() {
  if ($('#palette')) return;
  const items = paletteItems();
  const wrap = el(html`<div class="palette-backdrop" id="palette"><div class="palette" role="dialog" aria-label="Busca rápida">
    <div class="palette-input">${ic('search')}<input placeholder="Ir para…  (ex.: tickets, loja, farm)" autocomplete="off"><kbd class="kbd">Esc</kbd></div>
    <div class="palette-list"></div>
    <div class="palette-foot"><span><kbd class="kbd">↑</kbd><kbd class="kbd">↓</kbd> navegar</span><span><kbd class="kbd">Enter</kbd> abrir</span></div></div></div>`);
  document.body.appendChild(wrap);
  const input = $('input', wrap);
  const list = $('.palette-list', wrap);
  let shown = items;
  let idx = 0;
  const draw = () => {
    list.innerHTML = shown.length ? String(html`${shown.map((it, i) => html`<a href="${it.href}" class="palette-item ${i === idx ? 'focus' : ''}" data-i="${i}">${ic(it.icon || 'chevronRight')}<span>${it.label}</span><small>${it.group}</small></a>`)}`) : '<div class="palette-empty">Nenhuma página encontrada.</div>';
    list.querySelector('.focus')?.scrollIntoView({ block: 'nearest' });
  };
  const close = () => wrap.remove();
  const go = (it) => { close(); if (it) navigate(it.href); };
  input.addEventListener('input', () => { const q = norm(input.value); shown = items.filter((it) => !q || norm(`${it.label} ${it.group}`).includes(q)); idx = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(shown.length - 1, idx + 1); draw(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); draw(); }
    if (e.key === 'Enter') { e.preventDefault(); go(shown[idx]); }
    if (e.key === 'Escape') close();
  });
  list.addEventListener('click', (e) => { const a = e.target.closest('[data-i]'); if (!a) return; e.preventDefault(); go(shown[Number(a.dataset.i)]); });
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  draw();
  input.focus();
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && state.me) { e.preventDefault(); openPalette(); }
});

function updateBotPill(status) {
  state.botStatus = status;
  window.__bot = status;
  const dot = $('#bot-dot');
  const label = $('#bot-label');
  if (!dot) return;
  dot.className = `status-dot ${status.online ? 'on' : 'off'}`;
  label.textContent = status.online ? `Online • ${status.ping}ms` : 'Offline';
  const banner = $('#version-banner');
  const mm = status.versionMismatch;
  if (banner) {
    banner.innerHTML = !mm ? '' : String(html`<div class="callout ${mm.panelOlder ? 'warning' : 'danger'}" style="margin:16px 24px 0">
      <strong>${mm.panelOlder ? 'O painel (Render) está numa versão mais antiga que o bot.' : 'O bot na Discloud está desatualizado.'}</strong>
      ${mm.panelOlder ? 'Faça "Manual Deploy → Deploy latest commit" no Render.' : 'Na Discloud, clique em Rebuild e espere uns 3 minutos. Até lá, as funções novas não aparecem ou dão erro.'}
      <div class="small subtle" style="margin-top:4px">Bot: ${mm.bot} · Painel: ${mm.panel}</div></div>`);
  }
  document.dispatchEvent(new CustomEvent('bot:status', { detail: status }));
}

// ───────────────────────────── Data helpers for pages ─────────────────────────────

async function cached(key, loader, force = false) {
  if (!force && state.cache[key]) return state.cache[key];
  state.cache[key] = await loader();
  return state.cache[key];
}

function buildContext(guildId) {
  const base = `/guilds/${guildId}`;
  return {
    guild: state.guild,
    guildId,
    me: state.me,
    base,
    socket: state.socket,
    api,
    can: (module) => !!state.guild?.access.modules.includes(module),
    channels: (force) => cached(`${guildId}:channels`, () => api.get(`${base}/channels`), force),
    roles: (force) => cached(`${guildId}:roles`, () => api.get(`${base}/roles`), force),
    emojis: () => cached(`${guildId}:emojis`, () => api.get(`${base}/emojis`)),
    settings: (module) => api.get(`${base}/settings/${module}`),
    saveSettings: (module, data) => api.put(`${base}/settings/${module}`, data),
    on: (event, fn) => {
      if (!state.socket) return;
      state.socket.on(event, fn);
      state.cleanups.push(() => state.socket.off(event, fn));
    },
    onCleanup: (fn) => state.cleanups.push(fn),
    navigate,
    setTitle,
    refreshGuild: async () => { state.guild = await api.get(base); return state.guild; },
  };
}

function setTitle(title, crumb) {
  $('#page-title').textContent = title;
  $('#crumb').textContent = crumb ?? (state.guild ? state.guild.name : state.me.brandName);
  document.title = `${title} — ${state.me.brandName}`;
}

// ───────────────────────────── Router ─────────────────────────────

function parsePath() {
  const parts = window.location.pathname.replace(/^\/dashboard\/?/, '').split('/').filter(Boolean);
  if (!parts.length) return { page: state.me?.isClient ? 'portal' : 'servers' };
  if (state.me?.isClient && [...['status', 'system', 'bot-servers', 'bots', 'clients', 'sales-page'], 'central'].includes(parts[0])) return { page: 'portal' };
  if (parts[0] === 'preferencias') return { page: 'prefs' };
  if (parts[0] === 'chatbots') return { page: parts[1] ? (/^\d{1,9}$/.test(parts[1]) ? 'chatbot' : 'chatbots') : 'chatbots' };
  if (parts[0] === 'central') return { page: parts[1] ? `central-${parts[1]}` : 'central' };
  if (parts[0] === 'status') return { page: 'status' };
  if (parts[0] === 'system') return { page: 'system' };
  if (['bot-servers', 'bots', 'clients', 'sales-page'].includes(parts[0])) return { page: parts[0] };
  return { guildId: parts[0], page: parts[1] || 'overview' };
}

let navToken = 0;
async function route() {
  const token = ++navToken;
  state.cleanups.splice(0).forEach((fn) => { try { fn(); } catch { /* ignore */ } });
  $('#shell')?.classList.remove('nav-open');
  const { guildId, page } = parsePath();
  const content = $('#content');
  content.innerHTML = String(loadingState());

  try {
    if (guildId) {
      if (!/^\d{15,25}$/.test(guildId)) return navigate('/dashboard', true);
      if (state.guild?.id !== guildId) {
        state.guild = await api.get(`/guilds/${guildId}`);
        state.cache = {};
        state.socket?.emit('guild:join', guildId, (res) => { if (!res?.ok) notify.warning('Atualizações em tempo real indisponíveis'); });
      }
    } else if (state.guild) {
      state.guild = null;
      state.cache = {};
      state.socket?.emit('guild:leave');
    }
    const def = PAGES[page];
    if (!def) return navigate(guildId ? `/dashboard/${guildId}` : '/dashboard', true);
    if (def.module && !state.guild.access.modules.includes(def.module)) {
      renderNav(page);
      setTitle('Acesso negado');
      content.innerHTML = String(html`<div class="card card-body empty">${ic('lock')}<div>Você não tem acesso a este módulo.</div></div>`);
      return null;
    }
    if ((['system', 'bot-servers', 'bots', 'clients', 'sales-page'].includes(page) || page.startsWith('central')) && !state.me.isOwner) return navigate('/dashboard', true);
    renderNav(page);
    setTitle(def.title);
    const mod = await def.load();
    if (token !== navToken) return null;
    content.innerHTML = '';
    content.style.animation = 'none';
    void content.offsetHeight; // restart entrance animation
    content.style.animation = '';
    await mod.render(content, buildContext(guildId));
    if (token === navToken) decorateHead(content, def.icon || ({ servers: 'server', status: 'activity', system: 'lock', 'bot-servers': 'layers', bots: 'bot', clients: 'users', 'sales-page': 'globe', portal: 'idcard' })[page]);
    if (token === navToken) addHelpButton(content, page, def.title);
  } catch (err) {
    if (token !== navToken) return null;
    if (err.status === 403 || err.status === 404) {
      state.guild = null;
      renderNav('servers');
      setTitle('Indisponível');
      content.innerHTML = String(html`<div class="card card-body empty">${ic('lock')}<div>${err.message}</div><div style="margin-top:14px"><a class="btn btn-primary" href="/dashboard" data-link>${state.me.isClient ? 'Voltar para minha conta' : 'Voltar aos servidores'}</a></div></div>`);
    } else {
      content.innerHTML = String(html`<div class="card card-body empty">${ic('x')}<div>Erro ao carregar a página: ${err.message}</div></div>`);
      console.error(err);
    }
  }
  return null;
}

/** Ícone do módulo ao lado do título da página. */
function decorateHead(root, iconName) {
  const head = root.querySelector('.page-head');
  const title = head?.firstElementChild;
  if (!iconName || !title || title.classList.contains('with-icon')) return;
  title.classList.add('with-icon');
  title.insertAdjacentHTML('afterbegin', `<span class="page-icon">${String(ic(iconName))}</span>`);
}

export function navigate(path, replace = false) {
  if (replace) history.replaceState(null, '', path);
  else if (path !== window.location.pathname) history.pushState(null, '', path);
  return route();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank') return;
  e.preventDefault();
  navigate(a.getAttribute('href'));
});
window.addEventListener('popstate', route);

// ───────────────────────────── Realtime ─────────────────────────────

function connectSocket() {
  if (typeof window.io !== 'function') return null;
  const socket = window.io({ transports: ['websocket', 'polling'] });
  socket.on('connect', () => { if (state.guild) socket.emit('guild:join', state.guild.id, () => null); });
  socket.on('connect_error', (err) => { if (err.message === 'unauthorized') window.location.href = window.__loginPage || '/cliente'; });
  socket.on('disconnect', () => updateBotPill({ ...(state.botStatus || {}), online: false }));
  socket.on('bot:status', updateBotPill);
  socket.on('settings:updated', (p) => {
    if (p.by && p.by !== state.me.user.username) notify.info('Configuração atualizada', `${p.by} alterou ${p.module}`);
  });
  socket.on('ticket:opened', (p) => notify.info('Novo ticket', `#${p.number} • ${p.opener} (${p.category})`));
  socket.on('registration:new', (p) => notify.info('Novo registro', `${p.user} enviou um registro`));
  socket.on('form:new', (p) => notify.info('Nova resposta de formulário', `${p.user} respondeu "${p.form}"`));
  socket.on('suggestion:new', (p) => notify.info('Nova sugestão', `#${p.number} • ${p.title}`));
  return socket;
}

// ───────────────────────────── Boot ─────────────────────────────

(async function boot() {
  try {
    state.me = await api.get('/me');
    window.__isClient = !!state.me.isClient;
    window.__loginPage = state.me.isAdminLogin ? '/dono' : state.me.isClient ? '/cliente' : null;
  } catch {
    return;
  }
  setCsrf(state.me.csrfToken);
  renderShell();
  state.socket = connectSocket();
  // Fallback polling of the bot status if websockets are blocked.
  setInterval(async () => {
    if (state.socket?.connected) return;
    try { updateBotPill(await api.get('/bot/status')); } catch { /* ignore */ }
  }, 30_000);
  await route();
})();

export { state, fmtNumber, esc, raw, el, $$ };
