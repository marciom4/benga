import { html, ic, $, $$, emptyState, withLoading, notify, copyText, fmtRelative, confirmDialog } from '../ui.js';
import { pageHead } from '../components/common.js';

const STATUS = { open: ['Esperando você', 'warning'], answered: ['Respondido', 'success'], closed: ['Encerrado', ''] };

export async function render(root, ctx) {
  const qs = new URLSearchParams(window.location.search);
  let filter = '';
  let openId = Number(qs.get('t')) || null;
  let timer = null;
  ctx.onCleanup(() => clearInterval(timer));

  root.innerHTML = String(html`${pageHead('Tickets de suporte', 'Pedidos de ajuda enviados pelo site DRN Suporte. Responda aqui e o cliente vê no link do ticket.',
    html`<a class="btn btn-ghost" href="/suporte" target="_blank" rel="noopener">${ic('external')} Abrir o site</a>`)}
    <div class="stats grid grid-3" id="stats" style="margin-bottom:16px"></div>
    <div class="inbox"><div class="inbox-list card"><div class="fchips" style="padding:12px" id="filters"></div><div id="convs"></div></div>
    <div class="inbox-chat card" id="chat">${emptyState('Escolha um ticket à esquerda.', 'inbox')}</div></div>`);

  async function loadList() {
    const d = await ctx.api.get(`/system/support${filter ? `?status=${filter}` : ''}`);
    $('#stats', root).innerHTML = String(html`
      <div class="stat card"><span class="label">Esperando você</span><strong class="${d.counts.open ? 'text-warning' : ''}">${d.counts.open}</strong></div>
      <div class="stat card"><span class="label">Respondidos</span><strong>${d.counts.answered}</strong></div>
      <div class="stat card"><span class="label">Encerrados</span><strong>${d.counts.closed}</strong></div>`);
    $('#filters', root).innerHTML = String(html`${[['', 'Abertos'], ['open', 'Esperando você'], ['answered', 'Respondidos'], ['closed', 'Encerrados'], ['all', 'Todos']].map(([v, l]) => html`<button class="fchip ${filter === v ? 'active' : ''}" data-f="${v}">${l}</button>`)}`);
    $$('[data-f]', root).forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; loadList(); }));
    const box = $('#convs', root);
    box.innerHTML = String(d.rows.length ? html`${d.rows.map((t) => html`<button class="conv ${t.id === openId ? 'active' : ''}" data-id="${t.id}">
      <div class="conv-top"><strong class="truncate">${t.subject}</strong><span class="subtle small nowrap">${fmtRelative(t.updated_at)}</span></div>
      <div class="conv-bottom"><span class="small muted truncate">${t.protocol} · ${t.name} · ${t.company}</span>${t.unread ? html`<span class="unread">${t.unread}</span>` : ''}</div>
      <div class="conv-tags"><span class="badge ${STATUS[t.status][1]}">${STATUS[t.status][0]}</span><span class="badge">${t.category_label}</span></div></button>`)}`
      : html`<div style="padding:16px">${emptyState('Nenhum ticket aqui.', 'inbox')}</div>`);
    $$('[data-id]', box).forEach((b) => b.addEventListener('click', () => openTicket(Number(b.dataset.id))));
  }

  async function openTicket(id) {
    openId = id;
    const t = await ctx.api.get(`/system/support/${id}`);
    const chat = $('#chat', root);
    chat.innerHTML = String(html`<div class="chat-head"><div><strong>${t.protocol} · ${t.subject}</strong>
        <div class="subtle small">${t.name} · <b>${t.company}</b> · ${t.product_label} · ${t.category_label}</div>
        <div class="subtle small">Contato: <span class="mono">${t.contact}</span></div></div>
        <div class="btn-group">
          <button class="btn btn-ghost btn-sm" id="copy-link" title="Copiar o link do ticket para mandar ao cliente">${ic('copy')} Link</button>
          ${t.status !== 'closed' ? html`<button class="btn btn-ghost btn-sm" data-st="closed">${ic('check')} Encerrar</button>` : html`<button class="btn btn-ghost btn-sm" data-st="open">${ic('refresh')} Reabrir</button>`}
          <button class="btn btn-ghost btn-sm" id="del" title="Apagar">${ic('trash')}</button></div></div>
      <div class="chat-msgs" id="msgs">${t.messages.map((m) => m.sender === 'system'
        ? html`<div class="subtle small" style="text-align:center">${m.text} · ${fmtRelative(m.created_at)}</div>`
        : html`<div class="bub ${m.sender === 'staff' ? 'agent' : 'visitor'}"><div class="bub-text">${m.text}</div><div class="bub-meta">${m.sender === 'staff' ? 'Equipe' : t.name} · ${fmtRelative(m.created_at)}</div></div>`)}</div>
      <div class="chat-reply"><textarea class="textarea" id="reply" rows="3" maxlength="4000" placeholder="Escreva a resposta... (Ctrl+Enter envia)"></textarea><button class="btn btn-primary" id="send">${ic('send')}</button></div>`);
    const msgs = $('#msgs', chat); msgs.scrollTop = msgs.scrollHeight;
    $('#copy-link', chat).addEventListener('click', () => copyText(`${location.origin}${t.link}`));
    $$('[data-st]', chat).forEach((b) => b.addEventListener('click', () => withLoading(b, async () => { await ctx.api.post(`/system/support/${id}/status`, { status: b.dataset.st }); await openTicket(id); await loadList(); })));
    $('#del', chat).addEventListener('click', async () => {
      if (!await confirmDialog({ title: `Apagar ${t.protocol}?`, message: 'O ticket e as mensagens somem para sempre, e o link do cliente para de funcionar.', confirmLabel: 'Apagar', danger: true })) return;
      await ctx.api.post(`/system/support/${id}/remove`, {});
      openId = null;
      chat.innerHTML = String(emptyState('Ticket apagado.', 'inbox'));
      notify.success('Ticket apagado.');
      loadList();
    });
    const send = async () => {
      const text = $('#reply', chat).value.trim();
      if (!text) return;
      await withLoading($('#send', chat), async () => { await ctx.api.post(`/system/support/${id}/reply`, { text }); await openTicket(id); await loadList(); }, { success: 'Resposta enviada. O cliente vê no link do ticket.' });
    };
    $('#send', chat).addEventListener('click', send);
    $('#reply', chat).addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
    loadList();
  }

  await loadList();
  if (openId) openTicket(openId).catch(() => { openId = null; });
  timer = setInterval(() => { if (!document.hidden) loadList(); }, 20_000);
}
