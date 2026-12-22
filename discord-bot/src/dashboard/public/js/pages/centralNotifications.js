import { html, ic, $, $$, emptyState, fmtRelative, fmtDate, withLoading, notify } from '../ui.js';
import { pageHead } from '../components/common.js';
import { refreshBell, browserAlerts } from '../components/bell.js';

export async function render(root, ctx) {
  ctx.setTitle('Avisos', 'Central');
  async function load() {
    const d = await ctx.api.get('/system/biz/notifications?limit=150');
    const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    root.innerHTML = String(html`${pageHead('Avisos', 'Tudo o que aconteceu no seu negócio: vendas, bots entregues, vencimentos, Pix com erro, bots fora do ar e tarefas atrasadas.',
      html`${d.unread ? html`<button class="btn btn-ghost" id="readAll">${ic('check')} Marcar tudo como lido</button>` : ''}<button class="btn btn-ghost" id="clear">${ic('trash')} Limpar lidos</button>`)}
      ${perm === 'default' ? html`<div class="callout" style="margin-bottom:16px;display:flex;justify-content:space-between;gap:12px;align-items:center">
        <div>${ic('bell')} Quer receber os avisos no celular ou no computador, mesmo com a Central em outra aba?</div>
        <button class="btn btn-primary btn-sm" id="allow">Ativar avisos</button></div>` : ''}
      <div class="card"><div class="card-body">
        ${d.rows.length ? html`<div class="notif-list">${d.rows.map((n) => html`<a class="notif ${n.read_at ? '' : 'unread'}" data-id="${n.id}" href="${n.link || '#'}" ${n.link ? 'data-link' : ''}>
          <span class="notif-icon">${n.icon}</span>
          <div class="notif-text"><strong>${n.title}</strong>${n.body ? html`<div class="small muted" style="white-space:pre-line">${n.body}</div>` : ''}</div>
          <span class="small subtle nowrap" title="${fmtDate(n.created_at)}">${fmtRelative(n.created_at)}</span></a>`)}</div>`
          : emptyState('Nenhum aviso ainda. Quando algo acontecer, aparece aqui.', 'bell')}
      </div></div>`);
    $$('.notif', root).forEach((a) => a.addEventListener('click', () => {
      if (a.classList.contains('unread')) ctx.api.post('/system/biz/notifications/read', { id: a.dataset.id }).then(() => refreshBell()).catch(() => null);
    }));
    $('#readAll', root)?.addEventListener('click', (e) => withLoading(e.currentTarget, async () => { await ctx.api.post('/system/biz/notifications/read', { id: 'all' }); refreshBell(); await load(); }));
    $('#clear', root)?.addEventListener('click', (e) => withLoading(e.currentTarget, async () => { await ctx.api.post('/system/biz/notifications/clear'); await load(); }, { success: 'Avisos lidos apagados' }));
    $('#allow', root)?.addEventListener('click', async () => {
      const ok = await browserAlerts.request();
      if (ok) notify.success('Avisos ativados', 'Você vai ser avisado enquanto o painel estiver aberto (ou instalado como app).');
      await load();
    });
  }
  await load();
}
