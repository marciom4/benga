import { html, ic, $, notify, withLoading, fmtDate, emptyState, modal, confirmDialog } from '../ui.js';
import { pageHead } from '../components/common.js';

const TYPE = { 0: '#', 2: '🔊', 4: '📁', 5: '📢', 13: '🎙️', 15: '💬' };
const kb = (n) => (n < 1024 ? `${n} B` : `${Math.round(n / 1024)} KB`);

export async function render(root, ctx) {
  const full = ctx.guild.access.full;
  root.innerHTML = String(html`${pageHead('Backup do servidor', 'Guarda cargos, categorias, canais e permissões. Se alguém apagar canais ou cargos, a restauração recria o que está faltando.')}
    <div class="callout" style="margin-bottom:16px">A restauração <strong>só cria o que sumiu</strong>: não apaga nem muda nada que existe. Mensagens e membros não entram no backup (o Discord não permite). Para criar e restaurar, o bot precisa de "Gerenciar cargos" e "Gerenciar canais", com o cargo dele no topo.</div>
    <div id="progress"></div>
    <div class="card"><div class="card-head"><div><h3>Backups</h3><p class="muted small" id="count"></p></div>${full ? html`<button class="btn btn-primary" id="new">${ic('plus')} Fazer backup agora</button>` : ''}</div><div class="card-body" id="list"></div></div>`);
  let rows = [];

  async function load() {
    const d = await ctx.api.get(`${ctx.base}/backups`);
    rows = d.rows;
    $('#count', root).textContent = `${rows.length} de ${d.max}. ${full ? '' : 'Só administradores podem criar e restaurar.'}`;
    if (d.running) showProgress({ done: 0, total: 0, label: 'Restauração em andamento…' });
    const list = $('#list', root);
    if (!rows.length) { list.innerHTML = String(emptyState('Nenhum backup ainda. Faça um agora e outro sempre que mudar a estrutura do servidor.', 'download')); return; }
    list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Nome</th><th>Feito em</th><th>Por</th><th>Tamanho</th><th></th></tr></thead><tbody>
      ${rows.map((b) => html`<tr><td><strong>${b.name}</strong></td><td class="nowrap">${fmtDate(b.created_at)}</td><td>${b.created_by || '—'}</td><td>${kb(b.size)}</td>
        <td class="nowrap"><div class="btn-group">
          <button class="btn btn-ghost btn-sm" data-check="${b.id}">${ic('eye')} Comparar</button>
          ${full ? html`<button class="btn btn-ghost btn-sm" data-restore="${b.id}">${ic('refresh')} Restaurar</button><button class="btn btn-ghost btn-sm" data-download="${b.id}" title="Baixar">${ic('download')}</button><button class="btn btn-ghost btn-sm" data-del="${b.id}" title="Apagar">${ic('trash')}</button>` : ''}
        </div></td></tr>`)}</tbody></table></div>`);
  }

  function showProgress(p) {
    const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
    $('#progress', root).innerHTML = String(html`<div class="card" style="margin-bottom:16px"><div class="card-body"><strong>Restaurando…</strong> ${p.total ? `${p.done} de ${p.total}` : ''} <span class="muted small">${p.label || ''}</span>
      <div class="progress" style="margin-top:8px"><div style="width:${pct}%"></div></div></div></div>`);
  }

  async function compare(b, restore = false) {
    const p = await ctx.api.get(`${ctx.base}/backups/${b.id}/preview`);
    const nothing = !p.roles.length && !p.channels.length;
    const m = modal({
      title: restore ? `Restaurar: ${b.name}` : `Comparar: ${b.name}`,
      body: html`<p class="muted">O backup tem ${p.totalRoles} cargos e ${p.totalChannels} canais.</p>
        ${nothing ? html`<div class="callout success">Nada está faltando: o servidor tem tudo o que está neste backup.</div>` : html`
          <p><strong>Está faltando no servidor:</strong></p>
          ${p.roles.length ? html`<div class="field-label">Cargos (${p.roles.length})</div><p class="small">${p.roles.join(', ')}</p>` : ''}
          ${p.channels.length ? html`<div class="field-label">Canais (${p.channels.length})</div><p class="small">${p.channels.map((c) => `${TYPE[c.type] || '#'} ${c.name}`).join(', ')}</p>` : ''}
          ${restore ? html`<div class="field" style="margin-top:14px"><label>Digite o nome do servidor para confirmar</label><input class="input" id="confirm" placeholder="${ctx.guild.name}"></div>` : ''}`}`,
      actions: restore && !nothing ? [{ label: 'Cancelar' }, { label: 'Recriar o que falta', class: 'btn-primary', onClick: async ({ button, close }) => {
        const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/backups/${b.id}/restore`, { confirm: $('#confirm', m.root).value }));
        if (r) { close(); showProgress({ done: 0, total: p.roles.length + p.channels.length, label: 'Começando…' }); notify.info('Restauração começou', 'Pode levar alguns minutos por causa dos limites do Discord.'); }
      } }] : [{ label: 'Fechar' }],
    });
  }

  ctx.on('backup:progress', (p) => showProgress(p));
  ctx.on('backup:done', (r) => {
    $('#progress', root).innerHTML = String(html`<div class="callout ${r.failed.length ? 'warning' : 'success'}" style="margin-bottom:16px">Restauração terminada: ${r.roles} cargo(s) e ${r.channels} canal(is) recriados.${r.failed.length ? ` Falharam: ${r.failed.slice(0, 5).join(', ')}` : ''}</div>`);
    ctx.channels(true); ctx.roles(true);
  });

  $('#new', root)?.addEventListener('click', async (e) => {
    const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/backups`, {}));
    if (r) { notify.success('Backup feito', `${r.roles} cargos e ${r.channels} canais`); load(); }
  });
  $('#list', root).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-check],[data-restore],[data-download],[data-del]');
    if (!b) return;
    const item = rows.find((r) => r.id === Number(b.dataset.check || b.dataset.restore || b.dataset.download || b.dataset.del));
    if (b.dataset.check) return compare(item);
    if (b.dataset.restore) return compare(item, true);
    if (b.dataset.download) {
      const data = await withLoading(b, () => ctx.api.get(`${ctx.base}/backups/${item.id}/download`));
      if (!data) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = `backup-${ctx.guild.name.replace(/[^\w-]+/g, '_')}-${item.id}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return;
    }
    if (!(await confirmDialog({ title: 'Apagar backup', message: `Apagar "${item.name}"?`, confirmLabel: 'Apagar', danger: true }))) return;
    const r = await withLoading(b, () => ctx.api.del(`${ctx.base}/backups/${item.id}`));
    if (r) { notify.success('Backup apagado'); load(); }
  });
  await load();
}
