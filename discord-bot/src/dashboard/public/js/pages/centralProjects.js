import { html, ic, $, emptyState, confirmDialog, withLoading, notify } from '../ui.js';
import { pageHead } from '../components/common.js';
import { brl, KIND_LABEL, formDialog } from '../components/biz.js';

export async function render(root, ctx) {
  ctx.setTitle('Projetos', 'Central DRN');
  root.innerHTML = String(html`${pageHead('Projetos', 'Separe o seu negócio em áreas: os bots, os sites, a cidade FiveM e o que vier depois. Vendas, clientes, lançamentos e tarefas podem ser ligados a um projeto.',
    html`<button class="btn btn-primary" id="new">${ic('plus')} Novo projeto</button>`)}<div id="body"></div>`);
  const body = $('#body', root);
  let rows = [];

  const form = (p = {}) => formDialog({
    title: p.id ? 'Editar projeto' : 'Novo projeto',
    fields: [
      { name: 'name', label: 'Nome', value: p.name || '', placeholder: 'Ex.: Bots Discord', max: 60 },
      { name: 'kind', label: 'Tipo', type: 'select', numeric: false, options: html`${Object.entries(KIND_LABEL).map(([k, l]) => html`<option value="${k}" ${(p.kind || 'outro') === k ? 'selected' : ''}>${l}</option>`)}` },
      { name: 'color', label: 'Cor', type: 'color', value: p.color || '#39ff88' },
      { name: 'archived', label: 'Situação', type: 'select', numeric: false, options: html`<option value="" ${!p.archived ? 'selected' : ''}>Ativo</option><option value="1" ${p.archived ? 'selected' : ''}>Arquivado</option>` },
      { name: 'notes', label: 'Anotações', type: 'textarea', value: p.notes || '', full: true },
    ],
    onSave: async (v) => {
      const payload = { ...v, archived: !!v.archived };
      if (p.id) await ctx.api.put(`/system/biz/projects/${p.id}`, payload); else await ctx.api.post('/system/biz/projects', payload);
      notify.success('Projeto salvo'); load();
    },
  });

  async function load() {
    ({ rows } = await ctx.api.get('/system/biz/projects'));
    body.innerHTML = String(rows.length ? html`<div class="grid grid-3">${rows.map((p) => html`<div class="card project-card ${p.archived ? 'archived' : ''}" style="--c:${p.color}">
      <div class="card-body"><div style="display:flex;justify-content:space-between;align-items:start;gap:10px">
        <div><div class="label">${KIND_LABEL[p.kind] || 'Outro'}${p.archived ? ' · arquivado' : ''}</div><h3 style="margin:4px 0 0">${p.name}</h3></div>
        <div><button class="btn btn-ghost btn-xs" data-edit="${p.id}">${ic('edit')}</button><button class="btn btn-ghost btn-xs" data-del="${p.id}">${ic('trash')}</button></div></div>
        ${p.notes ? html`<p class="subtle small" style="white-space:pre-wrap">${p.notes.slice(0, 200)}</p>` : ''}
        <div class="project-stats"><div><span>${brl(p.monthIn)}</span><small>no mês</small></div><div><span>${brl(p.totalIn - p.totalOut)}</span><small>lucro total</small></div>
          <div><span>${p.clients}</span><small>clientes</small></div><div><span>${p.dealsOpen}</span><small>vendas abertas</small></div><div><span>${p.tasksOpen}</span><small>tarefas</small></div></div>
      </div></div>`)}</div>` : html`<div class="card"><div class="card-body">${emptyState('Nenhum projeto ainda. Crie o primeiro, por exemplo "Bots Discord".', 'layers')}</div></div>`);
  }
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const p = rows.find((x) => x.id === Number(b.dataset.edit || b.dataset.del));
    if (b.dataset.edit) { form(p); return; }
    if (b.dataset.del && await confirmDialog({ title: 'Apagar projeto', message: `Apagar "${p.name}"? Vendas, clientes, lançamentos e tarefas continuam, só ficam sem projeto. Se quiser só esconder, use "Arquivado".`, confirmLabel: 'Apagar', danger: true })) {
      if (await withLoading(b, () => ctx.api.post(`/system/biz/projects/${p.id}/remove`), { success: 'Projeto apagado' })) load();
    }
  });
  $('#new', root).addEventListener('click', () => form());
  await load();
}
