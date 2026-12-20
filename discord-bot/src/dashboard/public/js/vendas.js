// Página de vendas: o texto vem do bot (editado pelo dono no painel). Tudo é escrito com textContent.
const $ = (s) => document.querySelector(s);
const fmt = (n) => new Intl.NumberFormat('pt-BR', { notation: n >= 10000 ? 'compact' : 'standard' }).format(Number(n) || 0);
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const safeUrl = (u) => (/^(https?:\/\/|\/|#)/.test(u || '') ? u : '');


function contactLinks(c) {
  const out = [];
  if (safeUrl(c.discord)) out.push(['Chamar no Discord', c.discord, 'btn-primary']);
  const wa = String(c.whatsapp || '').replace(/\D/g, '');
  if (wa.length >= 10) out.push(['WhatsApp', `https://wa.me/${wa.length <= 11 ? `55${wa}` : wa}`, 'btn-ghost']);
  const ig = String(c.instagram || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
  if (/^[\w.]{1,30}$/.test(ig)) out.push([`@${ig}`, `https://instagram.com/${ig}`, 'btn-ghost']);
  if (c.email) out.push([c.email, `mailto:${c.email}`, 'btn-ghost']);
  return out;
}

function render(p) {
  if (p.enabled === false) { $('#page').classList.add('hidden'); $('#off').classList.remove('hidden'); return; }
  const contacts = contactLinks(p.contact || {});
  const mainUrl = safeUrl(p.ctaUrl) || contacts[0]?.[1] || '#contato';
  const external = (a, url) => { a.href = url; if (/^https?:/.test(url)) { a.target = '_blank'; a.rel = 'noopener'; } };

  $('#badge span').textContent = p.badge || '';
  $('#badge').classList.toggle('hidden', !p.badge);
  $('#headline').textContent = p.headline;
  $('#subtitle').textContent = p.subtitle;
  document.querySelectorAll('[data-cta]').forEach((a) => { a.textContent = p.ctaText || 'Quero o meu bot'; external(a, mainUrl); });
  const hl = $('#highlights'); hl.replaceChildren(...(p.highlights || []).map((h) => make('li', '', h)));

  const feats = $('#features');
  feats.replaceChildren(...(p.features || []).map((f, i) => { const a = make('article'); const body = make('div'); body.append(make('h3', '', f.title), make('p', '', f.text)); a.append(make('span', 'idx', String(i + 1).padStart(2, '0')), body); return a; }));
  $('#recursos').classList.toggle('hidden', !p.features?.length);

  const plans = $('#plans');
  plans.replaceChildren(...(p.plans || []).map((pl) => {
    const card = make('article', `plan${pl.highlight ? ' hot' : ''}`);
    if (pl.highlight) card.append(make('span', 'tag', 'Mais escolhido'));
    card.append(make('h3', '', pl.name));
    const price = make('div', 'price'); price.append(make('strong', '', pl.price || 'Consulte'), make('span', '', pl.period || ''));
    card.append(price);
    if (pl.description) card.append(make('p', 'desc', pl.description));
    const ul = make('ul', 'checks'); ul.append(...(pl.features || []).map((t) => make('li', '', t)));
    const btn = make('a', `btn ${pl.highlight ? 'btn-primary' : 'btn-ghost'} btn-lg`, pl.buttonText || 'Falar com a gente');
    external(btn, safeUrl(pl.buttonUrl) || mainUrl);
    card.append(ul, btn);
    return card;
  }));
  plans.dataset.count = String(p.plans?.length || 0);
  $('#extras').replaceChildren(...(p.extras || []).map((x) => { const li = make('li'); li.append(make('span', '', x.name), make('strong', '', x.price || 'Consulte')); return li; }));
  $('#extras-box').classList.toggle('hidden', !p.extras?.length);
  $('#terms').replaceChildren(...(p.terms || []).map((t) => make('li', '', t)));
  $('#terms-box').classList.toggle('hidden', !p.terms?.length);
  $('#planos').classList.toggle('hidden', !p.plans?.length);

  $('#steps').replaceChildren(...(p.steps || []).map((s, i) => { const a = make('article'); a.append(make('span', 'num', String(i + 1)), make('h3', '', s.title), make('p', '', s.text)); return a; }));
  $('#como').classList.toggle('hidden', !p.steps?.length);

  $('#faq').replaceChildren(...(p.faq || []).map((f) => { const d = make('details'); d.append(make('summary', '', f.q), make('p', '', f.a)); return d; }));
  $('#duvidas').classList.toggle('hidden', !p.faq?.length);

  const cbox = $('#contacts');
  const links = contacts.length ? contacts : [[p.ctaText || 'Quero o meu bot', mainUrl, 'btn-primary']];
  cbox.replaceChildren(...links.map(([label, url, cls]) => { const a = make('a', `btn ${cls} btn-lg`, label); external(a, url); return a; }));
  $('#footer-note').textContent = p.footerNote || '';
  $('#page').removeAttribute('aria-busy');
}

async function load() {
  try {
    const res = await fetch('/api/public/sales-page', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    render(await res.json());
  } catch {
    $('#headline').textContent = 'Não foi possível carregar a página. Tente de novo em alguns segundos.';
  }
  try {
    const res = await fetch('/api/public/stats', { headers: { Accept: 'application/json' } });
    const s = await res.json();
    for (const el of document.querySelectorAll('[data-stat]')) el.textContent = fmt(s[el.dataset.stat]);
    if (!s.guilds) $('#stats-band').classList.add('hidden');
    if (s.brandName) {
      $('#brand-name').textContent = s.brandName;
      document.querySelectorAll('.brand-text').forEach((el) => { el.textContent = s.brandName; });
      document.title = `${s.brandName} — Planos e recursos`;
    }
    if (s.avatar) $('#brand-avatar').src = s.avatar;
  } catch { $('#stats-band').classList.add('hidden'); }
}

load();
