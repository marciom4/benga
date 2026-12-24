// DRN Suporte: abrir ticket e acompanhar pelo link secreto.
const $ = (s) => document.querySelector(s);
const KEY = 'drn:tickets';
const mine = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const remember = (t) => { const list = mine().filter((x) => x.token !== t.token); list.unshift(t); try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20))); } catch { /* sem armazenamento */ } };
const STATUS = { open: 'Esperando a equipe', answered: 'Respondido', closed: 'Encerrado' };
const fmt = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(method, url, body) {
  const res = await fetch(`/api${url}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Não foi possível concluir agora. Tente de novo.');
  return data;
}

const yearEl = $('#year'); if (yearEl) yearEl.textContent = new Date().getFullYear();
const m = /^\/suporte\/t\/([A-Za-z0-9_-]{20,40})\/?$/.exec(window.location.pathname);
if (m) ticketView(m[1]); else newView();

function newView() {
  const form = $('#form');
  const error = $('#error');
  const msg = $('#message');
  if (new URLSearchParams(location.search).get('assunto') === 'assistente') { $('#product').value = 'assistente'; $('#category').value = 'pedido'; $('#subject').value = 'Quero o DRN Assistente'; }
  msg.addEventListener('input', () => { $('#count').textContent = `${msg.value.length}/4000`; });
  // Lista dos tickets deste navegador
  const list = mine();
  $('#mine').innerHTML = list.length ? list.map((t) => `<a href="/suporte/t/${esc(t.token)}"><span><b>${esc(t.protocol)}</b> · ${esc(t.subject)}</span><span>→</span></a>`).join('') : '';
  $('#go').addEventListener('click', () => {
    const v = $('#code').value.trim();
    const mm = /([A-Za-z0-9_-]{20,40})\/?$/.exec(v);
    if (mm) window.location.href = `/suporte/t/${mm[1]}`;
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.hidden = true;
    const data = Object.fromEntries(new FormData(form).entries());
    for (const [k, label] of [['name', 'seu nome'], ['company', 'nome do projeto ou empresa'], ['contact', 'contato'], ['subject', 'assunto'], ['message', 'mensagem']]) {
      if (!String(data[k] || '').trim()) { error.textContent = `Preencha: ${label}.`; error.hidden = false; form[k].focus(); return; }
    }
    const btn = $('#submit');
    btn.disabled = true; btn.textContent = 'Enviando...';
    try {
      const r = await api('POST', '/support/tickets', data);
      remember({ token: r.token, protocol: r.protocol, subject: data.subject });
      window.location.href = `/suporte/t/${r.token}?novo=1`;
    } catch (err) {
      error.textContent = err.message; error.hidden = false;
      btn.disabled = false; btn.textContent = 'Enviar ticket';
    }
  });
}

function ticketView(token) {
  $('#view-new').hidden = true;
  $('#view-ticket').hidden = false;
  const link = `${location.origin}/suporte/t/${token}`;
  if (new URLSearchParams(location.search).get('novo')) {
    $('#saved').hidden = false;
    $('#saved-link').textContent = link;
    history.replaceState(null, '', location.pathname);
  }
  $('#copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); $('#copy').textContent = 'Copiado!'; } catch { /* sem permissão */ } });
  let last = 0;

  function draw(t) {
    remember({ token, protocol: t.protocol, subject: t.subject });
    document.title = `${t.protocol} — DRN Suporte`;
    $('#tk-protocol').textContent = `Ticket ${t.protocol}`;
    $('#tk-subject').textContent = t.subject;
    $('#tk-meta').textContent = `${t.name} · ${t.company} · ${t.category} · ${t.product} · aberto em ${fmt(t.created_at)}`;
    const st = $('#tk-status'); st.className = `st ${t.status}`; st.textContent = STATUS[t.status] || t.status;
    if (t.messages.length && t.messages.at(-1).id === last) return;
    last = t.messages.at(-1)?.id || 0;
    $('#thread').innerHTML = t.messages.map((mm) => {
      if (mm.from === 'system') return `<div class="bub2 system"><p>${esc(mm.text)}</p></div>`;
      const cls = mm.from === 'staff' ? 'staff' : 'me';
      return `<div class="bub2 ${cls}"><div class="who">${cls === 'staff' ? 'Equipe DRN' : esc(t.name)} · ${fmt(mm.created_at)}</div><p>${esc(mm.text)}</p></div>`;
    }).join('');
    $('#resolve').hidden = t.status === 'closed';
    $('#send').textContent = t.status === 'closed' ? 'Reabrir com nova mensagem' : 'Enviar resposta';
  }

  const load = () => api('GET', `/support/t/${token}`).then(draw).catch((err) => {
    $('#view-ticket .wrap').innerHTML = `<div class="panel-box" style="text-align:center"><h3>Ticket não encontrado</h3><p class="sub">${esc(err.message)}</p><a class="btn btn-primary" href="/suporte">Abrir um ticket</a></div>`;
    clearInterval(timer);
  });
  load();
  const timer = setInterval(() => { if (!document.hidden) load(); }, 20_000);

  $('#reply-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('#reply').value.trim();
    const err = $('#reply-error');
    err.hidden = true;
    if (!text) return;
    const btn = $('#send'); btn.disabled = true;
    try { draw(await api('POST', `/support/t/${token}/reply`, { text })); $('#reply').value = ''; } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    btn.disabled = false;
  });
  $('#resolve').addEventListener('click', async () => {
    if (!confirm('Marcar este ticket como resolvido?')) return;
    try { draw(await api('POST', `/support/t/${token}/close`)); } catch (ex) { $('#reply-error').textContent = ex.message; $('#reply-error').hidden = false; }
  });
}
