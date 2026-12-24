import { html, ic, $, emptyState, promptDialog, notify } from '../ui.js';
import { pageHead } from '../components/common.js';
import { groupedBarChart } from '../components/charts.js';
import { brl, dayLabel, stat, projectChip, clientName } from '../components/biz.js';

export async function render(root, ctx) {
  ctx.setTitle('Central DRN', 'Gestão');
  const d = await ctx.api.get('/system/biz/overview');
  const now = Date.now();
  const monthName = new Date(`${d.month}-15`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const empty = !d.counts.clients && !d.counts.projects && !d.monthIn && !d.monthOut && !d.tasksOpen;

  root.innerHTML = String(html`${pageHead('Central DRN', `O seu negócio num lugar só: vendas, clientes, dinheiro e tarefas. Resumo de ${monthName}.`,
    html`<a class="btn btn-ghost" href="/dashboard/central/finance" data-link>${ic('dollar')} Lançar no caixa</a><a class="btn btn-primary" href="/dashboard/central/sales" data-link>${ic('plus')} Nova venda</a>`)}
    ${empty ? html`<div class="card"><div class="card-body"><h3 style="margin-top:0">Comece por aqui</h3>
      <ol class="steps-list"><li>Crie os seus <a href="/dashboard/central/projects" data-link>projetos</a> (ex.: Bots Discord, Sites, Cidade FiveM).</li>
      <li>Cadastre as <a href="/dashboard/central/sales" data-link>vendas e os clientes</a>. A entrada e o final (50% + 50%) e a hospedagem mensal entram no caixa com um clique.</li>
      <li>Anote os gastos no <a href="/dashboard/central/finance" data-link>financeiro</a> e organize o trabalho em <a href="/dashboard/central/tasks" data-link>tarefas</a>.</li></ol></div></div>` : ''}
    <div class="card goal-card"><div class="card-body">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div><div class="label">${ic('target')} Meta de ${monthName.split(' ')[0]}</div>
          <div class="goal-num"><strong>${brl(d.monthIn)}</strong> <span class="muted">${d.goal ? `de ${brl(d.goal)}` : '· sem meta definida'}</span></div></div>
        <button class="btn btn-ghost btn-sm" id="setGoal">${ic('edit')} ${d.goal ? 'Mudar meta' : 'Definir meta'}</button>
      </div>
      ${d.goal ? html`<div class="goal-bar"><span style="width:${Math.min(100, Math.round((d.monthIn / d.goal) * 100))}%"></span></div>
        <div class="small muted" style="margin-top:6px">${d.monthIn >= d.goal ? '🎉 Meta batida!' : `Faltam ${brl(d.goal - d.monthIn)} · ${Math.round((d.monthIn / d.goal) * 100)}%`}</div>` : ''}
    </div></div>
    <div class="grid grid-4">
      ${stat('Entrou no mês', brl(d.monthIn), 'Vendas, mensalidades e outros', 'good')}
      ${stat('Saiu no mês', brl(d.monthOut), 'Gastos lançados')}
      ${stat('Lucro do mês', brl(d.profit), d.profit >= 0 ? 'Entradas menos saídas' : 'Mês no vermelho', d.profit >= 0 ? 'good' : 'bad')}
      ${stat('A receber', brl(d.receivable), 'Entradas e finais em aberto')}
      ${stat('Mensalidades', brl(d.mrr), 'Hospedagem por mês')}
      ${stat('Vendas em andamento', String(d.dealsOpen), 'Propostas e projetos sendo feitos')}
      ${stat('Tarefas abertas', String(d.tasksOpen), d.tasksLate ? `${d.tasksLate} atrasada(s)` : 'Nenhuma atrasada', d.tasksLate ? 'bad' : '')}
      ${stat('Clientes', String(d.counts.clients), `${d.counts.projects} projeto(s) ativo(s)`)}
    </div>
    <div class="grid grid-2">
      <div class="card"><div class="card-head"><div><h3>Caixa dos últimos 6 meses</h3></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-cash"></canvas></div></div></div>
      <div class="card"><div class="card-head"><div><h3>Mensalidades atrasadas</h3><p class="muted small">Hospedagem vencida ou nunca paga.</p></div></div><div class="card-body" id="late"></div></div>
      <div class="card"><div class="card-head"><div><h3>Para receber</h3></div><a class="btn btn-ghost btn-sm" href="/dashboard/central/sales" data-link>Ver vendas</a></div><div class="card-body" id="recv"></div></div>
      <div class="card"><div class="card-head"><div><h3>Próximas tarefas</h3></div><a class="btn btn-ghost btn-sm" href="/dashboard/central/tasks" data-link>Ver tarefas</a></div><div class="card-body" id="tasks"></div></div>
    </div>`);

  $('#setGoal', root).addEventListener('click', async () => {
    const v = await promptDialog({ title: 'Meta do mês', label: 'Quanto você quer faturar por mês? (em reais)', placeholder: d.goal ? String(d.goal / 100) : 'Ex.: 1500', multiline: false, required: true });
    if (v === null || v === undefined) return;
    try {
      await ctx.api.post('/system/biz/goal', { value: Number(String(v).replace(/\./g, '').replace(',', '.')) || 0 });
      notify.success('Meta salva');
      await render(root, ctx);
    } catch (err) { notify.error('Não foi possível salvar', err.message); }
  });

  const chart = groupedBarChart($('#c-cash', root), d.series.map((s) => s.label), [
    { label: 'Entradas', data: d.series.map((s) => s.in / 100), color: (getComputedStyle(document.documentElement).getPropertyValue('--primary-2').trim() || '#39ff88') },
    { label: 'Saídas', data: d.series.map((s) => s.out / 100), color: '#f05252' },
  ], { money: true });
  ctx.onCleanup(() => chart?.destroy());

  $('#late', root).innerHTML = String(d.hostingLate.length ? html`<div class="list">${d.hostingLate.map((x) => html`<div class="list-row">
      <div><strong>${x.title}</strong><div class="subtle small">${clientName(d.clients, x.client_id) || 'Sem cliente'} · ${x.hosting_paid_until ? `venceu em ${dayLabel(x.hosting_paid_until)}` : 'nunca paga'}</div></div>
      <span class="badge danger">${brl(x.hosting_monthly)}</span></div>`)}</div>` : emptyState('Tudo em dia.', 'check'));

  $('#recv', root).innerHTML = String(d.toReceive.length ? html`<div class="list">${d.toReceive.map((x) => html`<div class="list-row">
      <div><strong>${x.title}</strong><div class="subtle small">${clientName(d.clients, x.client_id) || 'Sem cliente'}${x.due_date ? ` · entrega ${dayLabel(x.due_date)}` : ''}</div></div>
      <div style="text-align:right"><strong class="mono">${brl(x.pending)}</strong><div class="subtle small">${x.deposit_paid_at ? 'falta o final' : 'falta a entrada'}</div></div></div>`)}</div>` : emptyState('Nada para receber.', 'dollar'));

  $('#tasks', root).innerHTML = String(d.nextTasks.length ? html`<div class="list">${d.nextTasks.map((t) => html`<div class="list-row">
      <div><strong>${t.title}</strong><div class="small">${projectChip(d.projects, t.project_id)}</div></div>
      <span class="badge ${t.due_date && t.due_date < now ? 'danger' : t.status === 'doing' ? 'warning' : ''}">${t.due_date ? (t.due_date < now ? `Atrasada · ${dayLabel(t.due_date)}` : dayLabel(t.due_date)) : (t.status === 'doing' ? 'Fazendo' : 'Sem prazo')}</span></div>`)}</div>` : emptyState('Nenhuma tarefa aberta.', 'checklist'));
}
