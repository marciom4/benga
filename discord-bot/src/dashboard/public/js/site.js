// Comportamento comum das páginas públicas: menu no celular, cabeçalho ao rolar e animação de entrada.
import { icon } from './icons.js';

const nav = document.querySelector('.nav');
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
