import { html, ic, $, emptyState, confirmDialog, withLoading, notify } from '../ui.js';
import { pageHead } from '../components/common.js';
import { toDateInput, dayLabel, projectChip, clientName, options, formDialog } from '../components/biz.js';

const COLS = [['todo', 'A fazer'], ['doing', 'Fazendo'], ['done', 'Feito']];
const PRIO = { alta: ['danger', 'Alta'], normal: ['', 'Normal'], baixa: ['', 'Baixa'] };

export async function render(root, ctx) {
  ctx.setTitle('Pedidos e tarefas', 'Central DRN');
  root.innerHTML = String(html`${pageHead('Pedidos e tarefas', 'Organize o trabalho em três colunas. Ligue a tarefa a um projeto, a uma venda ou a um cliente para achar tudo depois.',
    html`<button class="btn btn-primary" id="new">${ic('plus')} Nova tarefa</button>`)}
    <div class="card"><div class="card-body" style="display:flex;gap:10px;flex-wrap:wrap">
      <input class="input" id="quick" placeholder="Escreva uma tarefa e aperte Enter" maxlength="140" style="flex:1;min-width:220px">
      <select class="select" id="proj" style="max-width:220px"></select></div></div>
    <div class="kanban" id="board"></div>`);
  let data = null; let project = '';
  const board = $('#board', root);

  const form = (t = {}) => formDialog({
    title: t.id ? 'Editar tarefa' : 'Nova tarefa',
    fields: [
      { name: 'title', label: 'Tarefa', value: t.title || '', full: true, max: 140 },
      { name: 'status', label: 'Coluna', type: 'select', numeric: false, options: html`${COLS.map(([k, l]) => html`<option value="${k}" ${(t.status || 'todo') === k ? 'selected' : ''}>${l}</option>`)}` },
      { name: 'priority', label: 'Prioridade', type: 'select', numeric: false, options: html`${Object.entries(PRIO).map(([k, [, l]]) => html`<option value="${k}" ${(t.priority || 'normal') === k ? 'selected' : ''}>${l}</option>`)}` },
      { name: 'due_date', label: 'Prazo', type: 'date', value: toDateInput(t.due_date) },
      { name: 'project_id', label: 'Projeto', type: 'select', options: options(data.projects, t.project_id ?? (project ? Number(project) : null), 'Sem projeto') },
      { name: 'deal_id', label: 'Venda', type: 'select', options: options(data.deals, t.deal_id, 'Nenhuma') },
      { name: 'client_id', label: 'Cliente', type: 'select', options: options(data.clients, t.client_id, 'Nenhum') },
      { name: 'description', label: 'Detalhes', type: 'textarea', value: t.description || '', full: true },
    ],
    onSave: async (v) => { if (t.id) await ctx.api.put(`/system/biz/tasks/${t.id}`, v); else await ctx.api.post('/system/biz/tasks', v); notify.success('Tarefa salva'); load(); },
  });

  function draw() {
    const now = Date.now();
    const rows = data.rows.filter((t) => !project || t.project_id === Number(project));
    board.innerHTML = String(html`${COLS.map(([k, label], ci) => {
      const list = rows.filter((t) => t.status === k);
      return html`<div class="kanban-col"><div class="kanban-head"><span>${label}</span><span class="count">${list.length}</span></div>
        ${list.length ? list.map((t) => html`<div class="kanban-card ${t.status === 'done' ? 'done' : ''}">
          <div class="kanban-title">${t.title}</div>
          ${t.description ? html`<div class="subtle small" style="white-space:pre-wrap">${t.description.slice(0, 160)}</div>` : ''}
          <div class="kanban-meta">${t.project_id ? projectChip(data.projects, t.project_id) : ''}
            ${t.priority !== 'normal' ? html`<span class="badge ${PRIO[t.priority][0]}">${PRIO[t.priority][1]}</span>` : ''}
            ${t.due_date ? html`<span class="badge ${t.status !== 'done' && t.due_date < now ? 'danger' : ''}">${ic('calendar')} ${dayLabel(t.due_date)}</span>` : ''}
            ${t.client_id ? html`<span class="subtle small">${clientName(data.clients, t.client_id)}</span>` : ''}</div>
          <div class="kanban-actions">
            ${ci > 0 ? html`<button class="btn btn-ghost btn-xs" data-move="${COLS[ci - 1][0]}" data-id="${t.id}" title="Voltar">‹</button>` : ''}
            ${ci < 2 ? html`<button class="btn btn-ghost btn-xs" data-move="${COLS[ci + 1][0]}" data-id="${t.id}">${ci === 0 ? 'Começar ›' : 'Concluir ✓'}</button>` : ''}
            <span style="flex:1"></span>
            <button class="btn btn-ghost btn-xs" data-edit="${t.id}" title="Editar">${ic('edit')}</button><button class="btn btn-ghost btn-xs" data-del="${t.id}" title="Apagar">${ic('trash')}</button></div>
        </div>`) : html`<div class="kanban-empty">Nada aqui.</div>`}
        ${k === 'done' && data.doneOld ? html`<div class="subtle small" style="padding:6px 4px">+${data.doneOld} concluída(s) há mais de 30 dias.</div>` : ''}</div>`;
    })}`);
  }

  async function load() {
    data = await ctx.api.get('/system/biz/tasks');
    $('#proj', root).innerHTML = String(html`<option value="">Todos os projetos</option>${data.projects.map((p) => html`<option value="${p.id}" ${String(p.id) === project ? 'selected' : ''}>${p.name}</option>`)}`);
    draw();
  }

  board.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const t = data.rows.find((x) => x.id === Number(b.dataset.id || b.dataset.edit || b.dataset.del));
    if (b.dataset.move) { if (await withLoading(b, () => ctx.api.put(`/system/biz/tasks/${t.id}`, { status: b.dataset.move }))) load(); return; }
    if (b.dataset.edit) { form(t); return; }
    if (b.dataset.del && await confirmDialog({ title: 'Apagar tarefa', message: `Apagar "${t.title}"?`, confirmLabel: 'Apagar', danger: true })) {
      if (await withLoading(b, () => ctx.api.post(`/system/biz/tasks/${t.id}/remove`), { success: 'Tarefa apagada' })) load();
    }
  });
  $('#quick', root).addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !e.target.value.trim()) return;
    const title = e.target.value.trim(); e.target.value = '';
    try { await ctx.api.post('/system/biz/tasks', { title, project_id: project ? Number(project) : null }); load(); } catch (err) { notify.error('Não foi possível salvar', err.message); }
  });
  $('#proj', root).addEventListener('change', (e) => { project = e.target.value; draw(); });
  $('#new', root).addEventListener('click', () => form());
  await load();
}
