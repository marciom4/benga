/**
 * Sino de avisos da Central (só para o dono): mostra quantos avisos não lidos há,
 * busca de tempos em tempos e, se permitido, mostra um aviso do navegador para os novos.
 */
import { api } from '../api.js';
import { ic } from '../ui.js';

const POLL_MS = 45_000;
const LAST = 'drn:notif-last';
let timer = null;
let bellEl = null;

export const browserAlerts = {
  async request() {
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    return (await Notification.requestPermission()) === 'granted';
  },
  show(n) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const body = n.body ? n.body.replace(/\n/g, ' ').slice(0, 160) : '';
    const open = () => { window.focus(); if (n.link) { history.pushState(null, '', n.link); window.dispatchEvent(new PopStateEvent('popstate')); } };
    navigator.serviceWorker?.getRegistration?.().then((reg) => {
      if (reg?.showNotification) reg.showNotification(`${n.icon} ${n.title}`, { body, icon: '/img/icon-192.png', badge: '/img/icon-192.png', tag: `drn-${n.id}`, data: { link: n.link } });
      else { const x = new Notification(`${n.icon} ${n.title}`, { body, icon: '/img/icon-192.png', tag: `drn-${n.id}` }); x.onclick = open; }
    }).catch(() => null);
  },
};

function paint(count) {
  if (!bellEl) return;
  const badge = bellEl.querySelector('.bell-badge');
  badge.textContent = count > 99 ? '99+' : String(count);
  badge.hidden = !count;
  bellEl.title = count ? `${count} aviso(s) novo(s)` : 'Avisos';
}

export async function refreshBell() {
  try {
    const d = await api.get('/system/biz/notifications?unread=1&limit=10');
    paint(d.unread);
    const last = Number(localStorage.getItem(LAST) || 0);
    const fresh = d.rows.filter((n) => n.id > last);
    if (fresh.length) {
      if (last) fresh.slice(0, 3).reverse().forEach((n) => browserAlerts.show(n));
      localStorage.setItem(LAST, String(Math.max(...d.rows.map((n) => n.id))));
    }
  } catch { /* bot fora do ar: tenta de novo depois */ }
}

/** Cria o sino na barra do topo. */
export function mountBell(container) {
  if (!container || bellEl) return;
  bellEl = document.createElement('a');
  bellEl.className = 'btn btn-ghost btn-sm bell';
  bellEl.href = '/dashboard/central/notifications';
  bellEl.setAttribute('data-link', '');
  bellEl.innerHTML = `${String(ic('bell'))}<span class="bell-badge" hidden>0</span>`;
  container.prepend(bellEl);
  refreshBell();
  clearInterval(timer);
  timer = setInterval(() => { if (!document.hidden) refreshBell(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBell(); });
}
