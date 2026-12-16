import { api, setCsrf } from './api.js';
import { html, raw, ic, el, $, $$, esc, avatar, notify, loadingState, fmtNumber } from './ui.js';

const PAGES = {
  servers: { title: 'Servidores', load: () => import('./pages/servers.js') },
  status: { title: 'Status do bot', load: () => import('./pages/status.js') },
  system: { title: 'Segurança do sistema', load: () => import('./pages/system.js') },
  'bot-servers': { title: 'Servidores do bot', load: () => import('./pages/botServers.js') },
  bots: { title: 'Bots conectados', load: () => import('./pages/bots.js') },
  clients: { title: 'Clientes', load: () => import('./pages/clients.js') },
  'sales-page': { title: 'Página de vendas', load: () => import('./pages/salespage.js') },
  portal: { title: 'Minha conta', load: () => import('./pages/portal.js') },
  overview: { title: 'Visão geral', module: 'overview', icon: 'grid', load: () => import('./pages/overview.js') },
  settings: { title: 'Configurações', module: 'settings', icon: 'settings', load: () => import('./pages/settings.js') },
  tickets: { title: 'Tickets', module: 'tickets', icon: 'ticket', load: () => import('./pages/tickets.js') },
  registration: { title: 'Registro', module: 'registration', icon: 'clipboard', load: () => import('./pages/registration.js') },
  forms: { title: 'Formulários', module: 'forms', icon: 'file', load: () => import('./pages/forms.js') },
  set: { title: 'Set', module: 'forms', icon: 'idcard', load: () => import('./pages/sets.js') },
  suggestions: { title: 'Sugestões', module: 'suggestions', icon: 'bulb', load: () => import('./pages/suggestions.js') },
  moderation: { title: 'Moderação', module: 'moderation', icon: 'shield', load: () => import('./pages/moderation.js') },
  levels: { title: 'Níveis', module: 'levels', icon: 'star', load: () => import('./pages/levels.js') },
  giveaways: { title: 'Sorteios', module: 'giveaways', icon: 'gift', load: () => import('./pages/giveaways.js') },
  whitelist: { title: 'Whitelist', module: 'whitelist', icon: 'checklist', load: () => import('./pages/whitelist.js') },
  fivem: { title: 'FiveM (cidade)', module: 'fivem', icon: 'gamepad', load: () => import('./pages/fivem.js') },
  farm: { title: 'Farm', module: 'farm', icon: 'layers', load: () => import('./pages/farm.js') },
  actions: { title: 'Ações', module: 'actions', icon: 'zap', load: () => import('./pages/actions.js') },
  chest: { title: 'Baú', module: 'chest', icon: 'inbox', load: () => import('./pages/chest.js') },
  sales: { title: 'Vendas da facção', module: 'sales', icon: 'star', load: () => import('./pages/sales.js') },
  store: { title: 'Loja', module: 'store', icon: 'gift', load: () => import('./pages/store.js') },
  voice: { title: 'Voz e contadores', module: 'voice', icon: 'server', load: () => import('./pages/voice.js') },
  activity: { title: 'Atividade e convites', module: 'activity', icon: 'activity', load: () => import('./pages/activity.js') },
  'custom-commands': { title: 'Comandos personalizados', module: 'customCommands', icon: 'zap', load: () => import('./pages/customCommands.js') },
  notifications: { title: 'Notificações', module: 'notifications', icon: 'megaphone', load: () => import('./pages/notifications.js') },
  community: { title: 'Comunidade', module: 'community', icon: 'star', load: () => import('./pages/community.js') },
  backups: { title: 'Backup do servidor', module: 'backups', icon: 'download', load: () => import('./pages/backups.js') },
  protection: { title: 'Proteção', module: 'protection', icon: 'lock', load: () => import('./pages/protection.js') },
  roles: { title: 'Cargos', module: 'roles', icon: 'tag', load: () => import('./pages/roles.js') },
  messages: { title: 'Central de mensagens', module: 'messages', icon: 'message', load: () => import('./pages/messages.js') },
  ai: { title: 'Inteligência artificial', module: 'ai', icon: 'bot', load: () => import('./pages/ai.js') },
  'auto-messages': { title: 'Mensagens automáticas', module: 'messages', icon: 'clock', load: () => import('./pages/autoMessages.js') },
  announcements: { title: 'Anúncios', module: 'announcements', icon: 'megaphone', load: () => import('./pages/announcements.js') },
  logs: { title: 'Logs', module: 'logs', icon: 'list', load: () => import('./pages/logs.js') },
  audit: { title: 'Auditoria', module: 'audit', icon: 'history', load: () => import('./pages/audit.js') },
  permissions: { title: 'Permissões do painel', module: 'permissions', icon: 'key', load: () => import('./pages/permissions.js') },
};

const NAV = [
  ['Geral', ['overview', 'activity', 'settings']],
  ['Módulos', ['tickets', 'store', 'registration', 'forms', 'set', 'suggestions', 'moderation', 'protection', 'roles', 'levels', 'giveaways', 'voice', 'community', 'custom-commands']],
  ['Cidade (FiveM)', ['whitelist', 'fivem', 'farm', 'actions', 'chest', 'sales']],
  ['Comunicação', ['messages', 'auto-messages', 'announcements', 'notifications', 'ai']],
  ['Administração', ['logs', 'audit', 'backups', 'permissions']],
];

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
          <div class="brand-logo">${brandName.slice(0, 1)}</div>
          <div><div class="brand-name">${brandName}</div><div class="brand-sub">Painel administrativo</div></div>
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
          ${isOwner ? html`<a class="btn btn-ghost btn-sm" href="/dashboard/system" data-link title="Segurança">${ic('lock')}</a>` : ''}
          ${isClient ? '' : html`<a class="pill" href="/dashboard/status" data-link id="bot-pill"><span class="status-dot" id="bot-dot"></span><span class="lbl" id="bot-label">Conectando...</span></a>`}
        </header>
        <div id="version-banner"></div>
        <main class="content" id="content"></main>
      </div>
    </div>`);

  $('#logout').addEventListener('click', async () => {
    let res = null;
    try { res = await api.post('/auth/logout'); } catch { /* ignore */ }
    window.location.href = res?.redirect || (state.me.isAdminLogin ? '/dono' : isClient ? '/cliente' : '/');
  });
  const shell = $('#shell');
  $('#menu-toggle').addEventListener('click', () => shell.classList.toggle('nav-open'));
  $('#backdrop').addEventListener('click', () => shell.classList.remove('nav-open'));
}

function renderNav(pageKey) {
  const nav = $('#nav');
  const switcher = $('#guild-switch');
  if (!state.guild) {
    switcher.innerHTML = '';
    if (state.me.isClient) {
      nav.innerHTML = String(html`<div class="nav-section"><div class="nav-title">Início</div>
        <a href="/dashboard" data-link class="${pageKey === 'portal' ? 'active' : ''}">${ic('idcard')}<span>Minha conta</span></a></div>`);
      return;
    }
    nav.innerHTML = String(html`<div class="nav-section"><div class="nav-title">Início</div>
      <a href="/dashboard" data-link class="${pageKey === 'servers' ? 'active' : ''}">${ic('server')}<span>Servidores</span></a>
      <a href="/dashboard/status" data-link class="${pageKey === 'status' ? 'active' : ''}">${ic('activity')}<span>Status do bot</span></a>
      ${state.me.isOwner ? html`<a href="/dashboard/bot-servers" data-link class="${pageKey === 'bot-servers' ? 'active' : ''}">${ic('layers')}<span>Servidores do bot</span></a>
        <a href="/dashboard/bots" data-link class="${pageKey === 'bots' ? 'active' : ''}">${ic('bot')}<span>Bots conectados</span></a>
        <a href="/dashboard/clients" data-link class="${pageKey === 'clients' ? 'active' : ''}">${ic('users')}<span>Clientes</span></a>
        <a href="/dashboard/sales-page" data-link class="${pageKey === 'sales-page' ? 'active' : ''}">${ic('star')}<span>Página de vendas</span></a>
        <a href="/dashboard/system" data-link class="${pageKey === 'system' ? 'active' : ''}">${ic('lock')}<span>Segurança</span></a>` : ''}
    </div>`);
    return;
  }
  const g = state.guild;
  switcher.innerHTML = String(html`<a class="guild-switch" href="/dashboard" data-link title="Trocar de servidor">
    ${avatar(g.icon, g.name, 'avatar square')}<span class="name truncate">${g.name}</span>${ic('chevron')}</a>`);
  nav.innerHTML = NAV.map(([title, keys]) => {
    const items = keys.filter((k) => g.access.modules.includes(PAGES[k].module));
    if (!items.length) return '';
    return String(html`<div class="nav-section"><div class="nav-title">${title}</div>${items.map((k) => html`
      <a href="/dashboard/${g.id}/${k}" data-link class="${k === pageKey ? 'active' : ''}">${ic(PAGES[k].icon)}<span>${PAGES[k].title}</span>
      ${k === 'tickets' || k === 'registration' || k === 'suggestions' ? html`<span class="badge hidden" data-badge="${k}"></span>` : ''}</a>`)}</div>`);
  }).join('');
}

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
      ${mm.panelOlder ? 'Faça "Manual Deploy → Deploy latest commit" no Render.' : 'Envie o zip novo para a Discloud. Até lá, páginas e funções novas (como FiveM, Whitelist e Bot na call) não aparecem ou dão erro.'}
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
  if (state.me?.isClient && ['status', 'system', 'bot-servers', 'bots', 'clients', 'sales-page'].includes(parts[0])) return { page: 'portal' };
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
    if (['system', 'bot-servers', 'bots', 'clients', 'sales-page'].includes(page) && !state.me.isOwner) return navigate('/dashboard', true);
    renderNav(page);
    setTitle(def.title);
    const mod = await def.load();
    if (token !== navToken) return null;
    content.innerHTML = '';
    content.style.animation = 'none';
    void content.offsetHeight; // restart entrance animation
    content.style.animation = '';
    await mod.render(content, buildContext(guildId));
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
  socket.on('connect_error', (err) => { if (err.message === 'unauthorized') window.location.href = '/auth/login'; });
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
