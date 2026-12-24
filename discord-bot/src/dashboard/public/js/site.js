// Comportamento comum das páginas públicas: menu no celular, cabeçalho ao rolar e animação de entrada.
import { icon } from './icons.js';

const nav = document.querySelector('.nav');
// Barra dos três sites: DRN Bots, DRN Suporte e DRN Assistente.
if (nav && !document.body.classList.contains('client-login')) {
  const here = window.location.pathname.startsWith('/suporte') ? 'suporte' : window.location.pathname.startsWith('/assistente') ? 'assistente' : 'bots';
  const bar = document.createElement('div');
  bar.className = 'sites-bar';
  bar.innerHTML = '<div class="wrap sites-inner">'
    + [['bots', '/', 'DRN Bots'], ['suporte', '/suporte', 'DRN Suporte'], ['assistente', '/assistente', 'DRN Assistente']]
      .map(([k, href, label]) => `<a href="${href}" class="${k === here ? 'on' : ''}"${k === here ? ' aria-current="page"' : ''}>${label}</a>`).join('')
    + '</div>';
  nav.prepend(bar);
}
if (nav) {
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const inner = nav.querySelector('.nav-inner');
  const links = [...nav.querySelectorAll('.links a, .nav-cta a')];
  if (inner && links.length) {
    const btn = document.createElement('button');
    btn.className = 'nav-toggle';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Abrir menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = icon('menu');
    inner.appendChild(btn);
    const menu = document.createElement('nav');
    menu.className = 'mobile-menu';
    for (const a of links) {
      const c = a.cloneNode(true);
      c.removeAttribute('id');
      if (!c.classList.contains('btn-primary')) c.className = '';
      menu.appendChild(c);
    }
    nav.appendChild(menu);
    const set = (open) => { menu.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); btn.innerHTML = icon(open ? 'x' : 'menu'); };
    btn.addEventListener('click', () => set(!menu.classList.contains('open')));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  }
}

// Ícones declarados no HTML: <span data-icon="shield"></span>
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
for (const el of document.querySelectorAll('[data-icon-row]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.iconRow));

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

const items = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window && items.length) {
  document.documentElement.classList.add('js-reveal');
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach((el) => io.observe(el));
} else items.forEach((el) => el.classList.add('in'));

export { icon };

// Partículas neon no topo das páginas e brilho que segue o mouse nos cartões.
const heroBg = document.querySelector('.hero-bg');
if (heroBg && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const box = document.createElement('div');
  box.className = 'sparks';
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('i');
    s.style.left = `${Math.random() * 100}%`;
    s.style.animationDuration = `${7 + Math.random() * 9}s`;
    s.style.animationDelay = `${-Math.random() * 14}s`;
    s.style.transform = `scale(${0.6 + Math.random()})`;
    box.appendChild(s);
  }
  heroBg.appendChild(box);
}
document.addEventListener('pointermove', (e) => {
  const card = e.target.closest?.('.plan, .feature-rows article');
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - r.left}px`);
  card.style.setProperty('--my', `${e.clientY - r.top}px`);
}, { passive: true });
