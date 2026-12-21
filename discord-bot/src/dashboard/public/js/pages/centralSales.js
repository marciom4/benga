import { html, ic, $, emptyState, confirmDialog, withLoading, notify } from '../ui.js';
import { pageHead, tabs } from '../components/common.js';
import { brl, reais, toDateInput, dayLabel, dealBadge, DEAL_STATUS, projectChip, clientName, options, formDialog, stat } from '../components/biz.js';

export async function render(root, ctx) {
  ctx.setTitle('Vendas e clientes', 'Central DRN');
  root.innerHTML = String(html`${pageHead('Vendas e clientes', 'Cada venda guarda o valor, a entrada e o final (50% + 50%) e a hospedagem mensal. Ao marcar um pagamento, ele entra sozinho no financeiro.',
    html`<button class="btn btn-ghost" id="newClient">${ic('users')} Novo cliente</button><button class="btn btn-primary" id="newDeal">${ic('plus')} Nova venda</button>`)}
    <div id="tabs"></div><div id="body"></div>`);
  const body = $('#body', root);
  let tab = 'deals'; let filter = '';
  let lists = { projects: [], clients: [] };

  const dealForm = (d = {}) => formDialog({
    title: d.id ? 'Editar venda' : 'Nova venda',
    fields: [
      { name: 'title', label: 'O que foi vendido', value: d.title || '', placeholder: 'Ex.: Bot Premium para a cidade X', full: true, max: 100 },
      { name: 'client_id', label: 'Cliente', type: 'select', options: options(lists.clients, d.client_id, 'Sem cliente'), help: 'Cadastre em "Novo cliente".' },
      { name: 'project_id', label: 'Projeto', type: 'select', options: options(lists.projects.filter((p) => !p.archived || p.id === d.project_id), d.project_id, 'Sem projeto') },
      { name: 'total', label: 'Valor total', type: 'money', value: reais(d.total), help: 'A entrada e o final são a metade cada.' },
      { name: 'hosting_monthly', label: 'Hospedagem por mês (opcional)', type: 'money', value: reais(d.hosting_monthly), help: 'Deixe 0 se não tiver mensalidade.' },
      { name: 'status', label: 'Situação', type: 'select', numeric: false, options: html`${Object.entries(DEAL_STATUS).map(([k, [, l]]) => html`<option value="${k}" ${(d.status || 'andamento') === k ? 'selected' : ''}>${l}</option>`)}` },
      { name: 'due_date', label: 'Prazo de entrega', type: 'date', value: toDateInput(d.due_date) },
      { name: 'notes', label: 'Anotações', type: 'textarea', value: d.notes || '', full: true },
    ],
    onSave: async (v) => { if (d.id) await ctx.api.put(`/system/biz/deals/${d.id}`, v); else await ctx.api.post('/system/biz/deals', v); notify.success('Venda salva'); load(); },
  });

  const clientForm = (c = {}) => formDialog({
    title: c.id ? 'Editar cliente' : 'Novo cliente',
    fields: [
      { name: 'name', label: 'Nome', value: c.name || '', max: 80 },
      { name: 'project_id', label: 'Projeto', type: 'select', options: options(lists.projects, c.project_id, 'Sem projeto') },
      { name: 'discord', label: 'Discord', value: c.discord || '', placeholder: '@usuario', max: 80 },
      { name: 'whatsapp', label: 'WhatsApp', value: c.whatsapp || '', placeholder: '(11) 99999-9999', max: 30 },
      { name: 'email', label: 'E-mail', value: c.email || '', max: 120 },
      { name: 'notes', label: 'Anotações', type: 'textarea', value: c.notes || '', full: true },
    ],
    onSave: async (v) => { if (c.id) await ctx.api.put(`/system/biz/clients/${c.id}`, v); else await ctx.api.post('/system/biz/clients', v); notify.success('Cliente salvo'); load(); },
  });

  const payCell = (d, part, label) => {
    const paidAt = d[`${part}_paid_at`];
    const value = d[part];
    if (!d.total) return html`<span class="subtle">—</span>`;
    return paidAt
      ? html`<button class="pay-chip paid" data-unpay="${part}" data-id="${d.id}" title="Recebido em ${dayLabel(paidAt)}. Clique para desfazer.">${ic('check')} ${label} ${brl(value)}</button>`
      : html`<button class="pay-chip" data-pay="${part}" data-id="${d.id}" ${d.status === 'cancelado' ? 'disabled' : ''}>${label} ${brl(value)}</button>`;
  };

  async function loadDeals() {
    const d = await ctx.api.get(`/system/biz/deals${filter ? `?status=${filter}` : ''}`);
    lists = d;
    const rows = d.rows;
    const sum = (f) => rows.reduce((a, x) => a + f(x), 0);
    body.innerHTML = String(html`<div class="grid grid-4">${stat('Vendido', brl(sum((x) => (x.status === 'cancelado' ? 0 : x.total))))}${stat('Recebido', brl(sum((x) => x.received)), '', 'good')}
      ${stat('Falta receber', brl(sum((x) => x.pending)))}${stat('Mensalidades', brl(sum((x) => (x.status === 'cancelado' ? 0 : x.hosting_monthly))), `${rows.filter((x) => x.hosting_late).length} atrasada(s)`, rows.some((x) => x.hosting_late) ? 'bad' : '')}</div>
      <div class="card"><div class="card-head"><div><h3>Vendas</h3></div>
        <select class="select" id="filter" style="max-width:220px"><option value="">Todas</option>${Object.entries(DEAL_STATUS).map(([k, [, l]]) => html`<option value="${k}" ${filter === k ? 'selected' : ''}>${l}</option>`)}</select></div>
      <div class="card-body">${rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Venda</th><th>Projeto</th><th>Total</th><th>Pagamentos</th><th>Hospedagem</th><th>Situação</th><th>Prazo</th><th></th></tr></thead><tbody>
        ${rows.map((x) => html`<tr>
          <td><strong>${x.title}</strong><div class="subtle small">${clientName(d.clients, x.client_id) || 'Sem cliente'}</div></td>
          <td>${projectChip(d.projects, x.project_id)}</td>
          <td class="mono nowrap">${brl(x.total)}</td>
          <td><div class="pay-group">${payCell(x, 'deposit', 'Entrada')}${payCell(x, 'final', 'Final')}</div></td>
          <td>${x.hosting_monthly ? html`<div class="nowrap"><span class="mono">${brl(x.hosting_monthly)}</span>/mês</div>
            <div class="small ${x.hosting_late ? 'danger-text' : 'subtle'}">${x.hosting_paid_until ? `pago até ${dayLabel(x.hosting_paid_until)}` : 'nunca paga'}</div>
            <button class="btn btn-ghost btn-xs" data-pay="hosting" data-id="${x.id}" ${x.status === 'cancelado' ? 'disabled' : ''}>${ic('plus')} Receber mês</button>` : html`<span class="subtle">—</span>`}</td>
          <td>${dealBadge(x.status)}</td>
          <td class="nowrap small ${x.due_date && x.due_date < Date.now() && x.status === 'andamento' ? 'danger-text' : ''}">${dayLabel(x.due_date)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-edit="${x.id}">${ic('edit')}</button><button class="btn btn-danger btn-xs" data-del="${x.id}">${ic('trash')}</button></td></tr>`)}
      </tbody></table></div>` : emptyState('Nenhuma venda ainda. Clique em "Nova venda".', 'cart')}</div></div>`);
    $('#filter', body).addEventListener('change', (e) => { filter = e.target.value; loadDeals(); });
    body.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const x = rows.find((r) => r.id === Number(b.dataset.id || b.dataset.edit || b.dataset.del));
      if (b.dataset.edit) return dealForm(x);
      if (b.dataset.del) {
        if (!(await confirmDialog({ title: 'Apagar venda', message: `Apagar "${x.title}"? Os lançamentos que já entraram no financeiro continuam lá.`, confirmLabel: 'Apagar', danger: true }))) return;
        if (await withLoading(b, () => ctx.api.post(`/system/biz/deals/${x.id}/remove`), { success: 'Venda apagada' })) loadDeals();
        return;
      }
      if (b.dataset.pay) {
        const label = { deposit: 'a entrada', final: 'o pagamento final', hosting: 'a mensalidade' }[b.dataset.pay];
        if (!(await confirmDialog({ title: 'Confirmar recebimento', message: `Marcar ${label} de "${x.title}" como recebida? O valor entra no financeiro com a data de hoje.`, confirmLabel: 'Recebi' }))) return;
        if (await withLoading(b, () => ctx.api.post(`/system/biz/deals/${x.id}/pay`, { part: b.dataset.pay }), { success: 'Pagamento registrado' })) loadDeals();
        return;
      }
      if (b.dataset.unpay) {
        if (!(await confirmDialog({ title: 'Desfazer pagamento', message: 'Desmarcar este pagamento? O lançamento dele sai do financeiro.', confirmLabel: 'Desfazer', danger: true }))) return;
        if (await withLoading(b, () => ctx.api.post(`/system/biz/deals/${x.id}/unpay`, { part: b.dataset.unpay }), { success: 'Pagamento desfeito' })) loadDeals();
      }
    };
  }

  async function loadClients() {
    const d = await ctx.api.get('/system/biz/clients');
    lists = d;
    const rows = d.rows;
    const wa = (n) => { const digits = String(n || '').replace(/\D/g, ''); return digits.length >= 10 ? `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}` : null; };
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Clientes</h3><p class="muted small">${rows.length} cliente(s).</p></div></div><div class="card-body">
      ${rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Cliente</th><th>Contato</th><th>Projeto</th><th>Vendas</th><th>Já pagou</th><th>Falta</th><th></th></tr></thead><tbody>
      ${rows.map((c) => html`<tr><td><strong>${c.name}</strong>${c.hostingLate ? html` <span class="badge danger">Mensalidade atrasada</span>` : ''}${c.notes ? html`<div class="subtle small truncate" style="max-width:280px">${c.notes}</div>` : ''}</td>
        <td class="small">${c.discord ? html`<div>💬 ${c.discord}</div>` : ''}${wa(c.whatsapp) ? html`<div><a href="${wa(c.whatsapp)}" target="_blank" rel="noopener">📱 ${c.whatsapp}</a></div>` : c.whatsapp ? html`<div>📱 ${c.whatsapp}</div>` : ''}${c.email ? html`<div><a href="mailto:${c.email}">✉️ ${c.email}</a></div>` : ''}${!c.discord && !c.whatsapp && !c.email ? html`<span class="subtle">—</span>` : ''}</td>
        <td>${projectChip(d.projects, c.project_id)}</td><td>${c.deals}</td><td class="mono nowrap">${brl(c.spent)}</td><td class="mono nowrap">${c.pending ? brl(c.pending) : html`<span class="subtle">—</span>`}</td>
        <td class="actions"><button class="btn btn-ghost btn-xs" data-edit="${c.id}">${ic('edit')}</button><button class="btn btn-danger btn-xs" data-del="${c.id}">${ic('trash')}</button></td></tr>`)}
      </tbody></table></div>` : emptyState('Nenhum cliente ainda. Clique em "Novo cliente".', 'users')}</div></div>`);
    body.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const c = rows.find((r) => r.id === Number(b.dataset.edit || b.dataset.del));
      if (b.dataset.edit) return clientForm(c);
      if (b.dataset.del) {
        if (!(await confirmDialog({ title: 'Apagar cliente', message: `Apagar "${c.name}"? As vendas e os lançamentos dele continuam, só ficam sem cliente.`, confirmLabel: 'Apagar', danger: true }))) return;
        if (await withLoading(b, () => ctx.api.post(`/system/biz/clients/${c.id}/remove`), { success: 'Cliente apagado' })) loadClients();
      }
      return null;
    };
  }

  const load = () => (tab === 'deals' ? loadDeals() : loadClients()).catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'deals', label: 'Vendas' }, { id: 'clients', label: 'Clientes' }], 'deals', (id) => { tab = id; load(); }));
  $('#newDeal', root).addEventListener('click', async () => { if (!lists.clients.length && !lists.projects.length) lists = await ctx.api.get('/system/biz/deals'); dealForm(); });
  $('#newClient', root).addEventListener('click', () => clientForm());
  await load();
}
