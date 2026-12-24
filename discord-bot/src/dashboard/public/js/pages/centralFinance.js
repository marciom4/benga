import { html, ic, $, emptyState, confirmDialog, withLoading, notify } from '../ui.js';
import { pageHead } from '../components/common.js';
import { groupedBarChart } from '../components/charts.js';
import { brl, reais, toDateInput, dayLabel, projectChip, clientName, options, formDialog, downloadText, stat } from '../components/biz.js';

const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

export async function render(root, ctx) {
  ctx.setTitle('Financeiro', 'Central DRN');
  let month = '';
  let chart = null;
  ctx.onCleanup(() => chart?.destroy());

  root.innerHTML = String(html`${pageHead('Financeiro', 'Tudo o que entra e sai, mês a mês. Os pagamentos marcados nas vendas já aparecem aqui sozinhos.',
    html`<button class="btn btn-ghost" id="out">${ic('download')} Saída</button><button class="btn btn-primary" id="in">${ic('plus')} Entrada</button>`)}<div id="body"></div>`);
  const body = $('#body', root);
  let data = null;

  const entryForm = (kind, e = {}) => formDialog({
    title: e.id ? 'Editar lançamento' : kind === 'in' ? 'Nova entrada' : 'Nova saída',
    fields: [
      { name: 'amount', label: 'Valor', type: 'money', value: reais(e.amount) },
      { name: 'date', label: 'Data', type: 'date', value: toDateInput(e.date || Date.now()) },
      { name: 'description', label: 'Descrição', value: e.description || '', placeholder: kind === 'in' ? 'Ex.: Comando adicional para o Luis' : 'Ex.: Discloud, domínio, anúncio', full: true },
      { name: 'category', label: 'Categoria', value: e.category || '', placeholder: kind === 'in' ? 'Venda, Hospedagem, Serviço…' : 'Hospedagem, Ferramentas, Anúncios…', help: data?.allCategories?.length ? `Já usadas: ${data.allCategories.slice(0, 8).join(', ')}` : '' },
      { name: 'project_id', label: 'Projeto', type: 'select', options: options(data?.projects || [], e.project_id, 'Sem projeto') },
      { name: 'client_id', label: 'Cliente', type: 'select', options: options(data?.clients || [], e.client_id, 'Sem cliente') },
    ],
    onSave: async (v) => {
      const payload = { ...v, kind: e.kind || kind, date: v.date || Date.now() };
      if (e.id) await ctx.api.put(`/system/biz/entries/${e.id}`, payload); else await ctx.api.post('/system/biz/entries', payload);
      notify.success('Lançamento salvo'); load();
    },
  });

  async function load() {
    data = await ctx.api.get(`/system/biz/finance${month ? `?month=${month}` : ''}`);
    month = data.month;
    const rawLabel = new Date(`${month}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
    const ins = data.categories.filter((c) => c.kind === 'in');
    const outs = data.categories.filter((c) => c.kind === 'out');
    const bar = (list, total, color) => (list.length ? html`<div style="display:grid;gap:10px">${list.map((c) => html`<div><div style="display:flex;justify-content:space-between;font-size:13px"><span>${c.category}</span><span class="mono">${brl(c.total)}</span></div>
      <div style="height:6px;background:rgba(255,255,255,.06);margin-top:4px"><div style="height:100%;width:${Math.round((c.total / Math.max(1, total)) * 100)}%;background:${color}"></div></div></div>`)}</div>` : emptyState('Nada lançado.', 'inbox'));
    chart?.destroy();
    body.innerHTML = String(html`<div class="month-bar"><button class="btn btn-ghost btn-sm" id="prev">‹</button><strong style="white-space:nowrap">${label}</strong><button class="btn btn-ghost btn-sm" id="next">›</button>
        <span style="flex:1"></span><button class="btn btn-ghost btn-sm" id="csv">${ic('download')} Baixar planilha</button></div>
      <div class="grid grid-3">${stat('Entradas', brl(data.in), '', 'good')}${stat('Saídas', brl(data.out), '', data.out ? 'bad' : '')}${stat('Saldo do mês', brl(data.balance), '', data.balance >= 0 ? 'good' : 'bad')}</div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><div><h3>Últimos 12 meses</h3></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-year"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>Por categoria</h3></div></div><div class="card-body"><div class="grid grid-2" style="gap:24px"><div><div class="label" style="margin-bottom:10px">Entradas</div>${bar(ins, data.in, 'var(--primary-2)')}</div><div><div class="label" style="margin-bottom:10px">Saídas</div>${bar(outs, data.out, '#f05252')}</div></div></div></div>
      </div>
      <div class="card"><div class="card-head"><div><h3>Lançamentos</h3><p class="muted small">${data.rows.length} no mês.</p></div></div><div class="card-body">
      ${data.rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Projeto</th><th>Cliente</th><th style="text-align:right">Valor</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td class="nowrap small">${dayLabel(r.date)}</td><td>${r.description || html`<span class="subtle">—</span>`}${r.deal_id ? html` <span class="badge">venda</span>` : ''}</td><td class="small">${r.category || '—'}</td>
          <td>${projectChip(data.projects, r.project_id)}</td><td class="small">${clientName(data.clients, r.client_id) || '—'}</td>
          <td class="mono nowrap" style="text-align:right;color:${r.kind === 'in' ? 'var(--primary-2, #39ff88)' : '#f05252'}">${r.kind === 'in' ? '+' : '−'} ${brl(r.amount)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-edit="${r.id}">${ic('edit')}</button><button class="btn btn-danger btn-xs" data-del="${r.id}">${ic('trash')}</button></td></tr>`)}</tbody></table></div>`
      : emptyState('Nenhum lançamento neste mês. Use os botões Entrada e Saída lá em cima.', 'dollar')}</div></div>`);
    chart = groupedBarChart($('#c-year', body), data.series.map((s) => s.label), [
      { label: 'Entradas', data: data.series.map((s) => s.in / 100), color: (getComputedStyle(document.documentElement).getPropertyValue('--primary-2').trim() || '#39ff88') },
      { label: 'Saídas', data: data.series.map((s) => s.out / 100), color: '#f05252' },
    ], { money: true });
    $('#prev', body).onclick = () => { month = shift(month, -1); load(); };
    $('#next', body).onclick = () => { month = shift(month, 1); load(); };
    $('#csv', body).onclick = async (e) => { const f = await withLoading(e.currentTarget, () => ctx.api.get(`/system/biz/finance/csv?month=${month}`)); if (f) downloadText(f.filename, f.csv); };
  }

  body.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-edit],button[data-del]'); if (!b) return;
    const r = data.rows.find((x) => x.id === Number(b.dataset.edit || b.dataset.del));
    if (b.dataset.edit) { entryForm(r.kind, r); return; }
    if (!(await confirmDialog({ title: 'Apagar lançamento', message: `Apagar "${r.description || brl(r.amount)}"?${r.deal_id ? ' Ele veio de uma venda: o pagamento continua marcado lá.' : ''}`, confirmLabel: 'Apagar', danger: true }))) return;
    if (await withLoading(b, () => ctx.api.post(`/system/biz/entries/${r.id}/remove`), { success: 'Lançamento apagado' })) load();
  });
  $('#in', root).addEventListener('click', () => entryForm('in'));
  $('#out', root).addEventListener('click', () => entryForm('out'));
  await load();
}
