import { html, ic, $, $$, notify, withLoading, modal, fmtDate, fmtRelative, fmtNumber, pager, emptyState, debounce, toggleRow, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, memberSearch } from '../components/common.js';
import { lineChart, barChart } from '../components/charts.js';
import { qs } from '../api.js';

const RANGES = { today: 'Hoje', week: 'Esta semana', month: 'Este mês', '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', '90d': 'Últimos 90 dias', all: 'Tudo' };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Vendas da facção', 'A equipe registra cada venda no Discord. Aqui você vê o faturamento, quem mais vende, os produtos mais vendidos, os compradores e todo o histórico.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const charts = [];
  const clearCharts = () => charts.splice(0).forEach((c) => c?.destroy());
  ctx.onCleanup(clearCharts);
  let currency = '$';
  const money = (v) => `${currency} ${fmtNumber(Math.round(v || 0))}`;

  const drawSwitch = () => {
    const on = ctx.guild.features?.sales === true;
    $('#switch', root).innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow('module-sales', on, `Registro de vendas ${on ? 'ligado' : 'desligado'}`, 'Desligado, o botão de vendas no Discord avisa que está desligado.')}</div></div>`);
    $('[name=module-sales]', root).addEventListener('change', async (e) => {
      try { await ctx.saveSettings('modules', { sales: e.target.checked }); await ctx.refreshGuild(); drawSwitch(); } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  drawSwitch();

  /** Registrar uma venda pelo painel. */
  async function newSaleDialog(onDone) {
    const s = await ctx.settings('sales');
    const products = s.products || [];
    const m = modal({
      title: 'Registrar venda',
      size: 'lg',
      body: html`<div class="form-grid">
        <div class="field"><label>Produto</label>${products.length ? html`<select class="select" id="ns-pick">${products.map((p) => html`<option value="${p.name}" data-price="${p.price || 0}">${p.emoji || ''} ${p.name}${p.price ? ` (${s.currency} ${fmtNumber(p.price)} cada)` : ''}</option>`)}${s.allowCustomProduct ? html`<option value="">Outro…</option>` : ''}</select>` : ''}
          <input class="input ${products.length ? 'hidden' : ''}" id="ns-item" maxlength="60" placeholder="Nome do produto" style="${products.length ? 'margin-top:8px' : ''}"></div>
        <div class="field"><label>Quantidade</label><input class="input" id="ns-qty" type="number" min="1" value="1"></div>
        <div class="field"><label>Valor total (${s.currency})</label><input class="input" id="ns-total" type="number" min="0" placeholder="Vazio = preço × quantidade"><span class="help" id="ns-calc"></span></div>
        <div class="field"><label>Comprador ${s.requireBuyer ? '' : '(opcional)'}</label><input class="input" id="ns-buyer" maxlength="80" placeholder="Nome, facção ou ID"></div>
        <div class="field"><label>Vendedor</label><div id="ns-seller"></div><span class="help">Vazio = você.</span></div>
        <div class="field"><label>Observação (opcional)</label><input class="input" id="ns-note" maxlength="200"></div></div>
        ${s.useChest ? html`<p class="small muted" style="margin:10px 0 0">${ic('inbox')} A quantidade sai do baú automaticamente.</p>` : ''}`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Registrar', class: 'btn-primary', onClick: async ({ close, button, root: r }) => {
          const pick = $('#ns-pick', r);
          const item = pick && pick.value ? pick.value : $('#ns-item', r).value.trim();
          const payload = { item, quantity: Number($('#ns-qty', r).value), total: $('#ns-total', r).value, buyer: $('#ns-buyer', r).value.trim(), note: $('#ns-note', r).value.trim(), sellerId: seller.getValue() || undefined };
          if (!item) return notify.warning('Escolha ou escreva o produto.');
          const res = await withLoading(button, () => ctx.api.post(`${ctx.base}/sales`, payload), { success: 'Venda registrada' });
          if (res) { close(); onDone?.(); }
        },
      }],
    });
    const r = m.root;
    const seller = memberSearch(ctx, { placeholder: 'Buscar membro' });
    $('#ns-seller', r).appendChild(seller.el);
    const calc = () => {
      const pick = $('#ns-pick', r);
      const opt = pick?.selectedOptions[0];
      const price = Number(opt?.dataset.price || 0);
      const qty = Number($('#ns-qty', r).value) || 0;
      $('#ns-calc', r).textContent = price && pick.value ? `Preço da tabela: ${s.currency} ${fmtNumber(price * qty)}` : '';
    };
    $('#ns-pick', r)?.addEventListener('change', (e) => { $('#ns-item', r).classList.toggle('hidden', !!e.target.value); calc(); });
    $('#ns-qty', r).addEventListener('input', calc);
    calc();
  }

  // ───────────── Resumo ─────────────
  async function overviewView() {
    let range = '30d';
    body.innerHTML = String(html`<div class="grid grid-4" id="cards" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div><h3>Faturamento por dia</h3><p class="muted small" id="rangeInfo"></p></div>
        <div class="btn-group"><select class="select" id="range" style="width:auto">${Object.entries(RANGES).map(([k, l]) => html`<option value="${k}" ${k === range ? 'selected' : ''}>${l}</option>`)}</select>
          <button class="btn btn-primary" id="new">${ic('plus')} Registrar venda</button></div></div>
        <div class="card-body"><div class="chart-wrap"><canvas id="c-rev"></canvas></div></div></div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><div><h3>Vendas por dia</h3></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-count"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>Resumo do período</h3></div></div><div class="card-body" id="rangeBox"></div></div>
      </div>
      <div class="card"><div class="card-head"><div><h3>Ranking de vendedores</h3></div></div><div class="card-body" id="sellers"></div></div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><div><h3>Produtos mais vendidos</h3></div></div><div class="card-body" id="products"></div></div>
        <div class="card"><div class="card-head"><div><h3>Melhores compradores</h3></div></div><div class="card-body" id="buyers"></div></div>
      </div>`);
    const card = (label, sum, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${money(sum.revenue)}</div><div class="subtle small">${fmtNumber(sum.count)} venda(s) · ${fmtNumber(sum.items)} itens</div></div>`;
    const table = (rows, cols, empty, iconName) => (rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th>${cols.map((c) => html`<th>${c[0]}</th>`)}</tr></thead><tbody>
      ${rows.map((r, i) => html`<tr><td>${i + 1}</td>${cols.map((c) => html`<td>${c[1](r)}</td>`)}</tr>`)}</tbody></table></div>` : emptyState(empty, iconName));
    const load = async () => {
      const d = await ctx.api.get(`${ctx.base}/sales${qs({ range })}`);
      currency = d.currency || '$';
      clearCharts();
      $('#cards', body).innerHTML = String(html`${card('Hoje', d.cards.today, 'clock')}${card('Esta semana', d.cards.week, 'calendar')}${card('Este mês', d.cards.month, 'activity', 'success')}${card(RANGES[range], d.cards.range, 'star', 'warning')}`);
      $('#rangeInfo', body).textContent = `${RANGES[range]} · gráfico mostra até 92 dias`;
      const rg = d.cards.range;
      $('#rangeBox', body).innerHTML = String(html`<div class="kv">
        <div><span class="muted">Faturamento</span><strong>${money(rg.revenue)}</strong></div>
        <div><span class="muted">Vendas concluídas</span><strong>${fmtNumber(rg.count)}</strong></div>
        <div><span class="muted">Itens vendidos</span><strong>${fmtNumber(rg.items)}</strong></div>
        <div><span class="muted">Ticket médio</span><strong>${money(rg.average)}</strong></div>
        <div><span class="muted">Comissões ${d.commissionPercent ? `(${d.commissionPercent}%)` : ''}</span><strong>${money(rg.commission)}</strong></div>
        <div><span class="muted">Vendedores</span><strong>${fmtNumber(rg.sellers)}</strong></div>
        <div><span class="muted">Compradores</span><strong>${fmtNumber(rg.buyers)}</strong></div>
        <div><span class="muted">Canceladas</span><strong>${fmtNumber(rg.cancelled)}</strong></div></div>`);
      charts.push(lineChart($('#c-rev', body), d.series, [{ key: 'revenue', label: `Faturamento (${currency})`, color: '#22c55e' }]));
      charts.push(barChart($('#c-count', body), d.series, [{ key: 'count', label: 'Vendas', color: '#38bdf8' }, { key: 'items', label: 'Itens', color: '#a3e635' }]));
      $('#sellers', body).innerHTML = String(table(d.sellers, [
        ['Vendedor', (r) => html`<strong>${r.seller_tag || r.seller_id}</strong><div class="subtle small">${r.seller_id}</div>`],
        ['Vendas', (r) => fmtNumber(r.count)], ['Itens', (r) => fmtNumber(r.items)], ['Faturamento', (r) => html`<strong>${money(r.revenue)}</strong>`], ['Comissão', (r) => money(r.commission)],
      ], 'Nenhuma venda nesse período.', 'users'));
      $('#products', body).innerHTML = String(table(d.products, [['Produto', (r) => html`<strong>${r.item}</strong>`], ['Qtd.', (r) => fmtNumber(r.items)], ['Faturamento', (r) => money(r.revenue)]], 'Nenhum produto vendido nesse período.', 'layers'));
      $('#buyers', body).innerHTML = String(table(d.buyers, [['Comprador', (r) => html`<strong>${r.buyer}</strong><div class="subtle small">última ${fmtRelative(r.last_at)}</div>`], ['Compras', (r) => fmtNumber(r.count)], ['Gastou', (r) => money(r.revenue)]], 'Nenhum comprador informado nesse período.', 'users'));
    };
    $('#range', body).addEventListener('change', (e) => { range = e.target.value; load(); });
    $('#new', body).addEventListener('click', () => newSaleDialog(load));
    ctx.on('sales:updated', () => load());
    await load();
  }

  // ───────────── Histórico ─────────────
  async function historyView() {
    const f = { range: '30d', status: '', search: '', from: '', to: '' };
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group" style="flex-wrap:wrap">
        <select class="select" id="range" style="width:auto">${Object.entries(RANGES).map(([k, l]) => html`<option value="${k}" ${k === f.range ? 'selected' : ''}>${l}</option>`)}<option value="custom">Escolher datas…</option></select>
        <span id="dates" class="hidden"><input class="input" type="date" id="from" style="width:auto"> até <input class="input" type="date" id="to" style="width:auto"></span>
        <select class="select" id="status" style="width:auto"><option value="">Todas</option><option value="done">Concluídas</option><option value="cancelled">Canceladas</option></select>
        <input class="input" id="search" placeholder="Buscar vendedor, comprador ou produto" style="width:280px"></div>
        <div class="btn-group"><button class="btn btn-ghost" id="csv">${ic('download')} Baixar planilha</button><button class="btn btn-primary" id="new">${ic('plus')} Registrar venda</button></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const params = () => (f.range === 'custom' ? { from: f.from, to: f.to } : { range: f.range });
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/sales/list${qs({ page, status: f.status, search: f.search, ...params() })}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhuma venda encontrada.', 'inbox')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Vendedor</th><th>Produto</th><th>Qtd.</th><th>Total</th><th>Comprador</th><th>Situação</th><th>Quando</th><th></th></tr></thead><tbody>
        ${data.rows.map((v) => html`<tr><td>${v.id}</td><td><strong>${v.seller_tag || v.seller_id}</strong><div class="subtle small">${v.seller_id}</div></td>
          <td>${v.item}${v.from_chest ? html` <span class="badge" title="Saiu do baú">${ic('inbox')}</span>` : ''}${v.note ? html`<div class="subtle small">${v.note}</div>` : ''}</td>
          <td>${fmtNumber(v.quantity)}</td><td><strong>${money(v.total)}</strong>${v.commission ? html`<div class="subtle small">comissão ${money(v.commission)}</div>` : ''}</td>
          <td>${v.buyer || html`<span class="subtle">—</span>`}</td>
          <td>${v.status === 'done' ? html`<span class="badge success">Concluída</span>` : html`<span class="badge danger">Cancelada</span>${v.cancelled_by ? html`<div class="subtle small">${v.cancelled_by}</div>` : ''}`}</td>
          <td title="${fmtDate(v.created_at)}">${fmtRelative(v.created_at)}</td>
          <td class="actions">${v.message_id ? html`<a class="btn btn-ghost btn-xs" href="https://discord.com/channels/${ctx.guildId}/${v.channel_id}/${v.message_id}" target="_blank" rel="noopener" title="Ver no Discord">${ic('external')}</a>` : ''}
            ${v.status === 'done' ? html`<button class="btn btn-ghost btn-xs" data-cancel="${v.id}" title="Cancelar venda">${ic('x')}</button>` : ''}</td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = async (ev) => {
        const b = ev.target.closest('[data-cancel]');
        if (!b) return;
        if (!(await confirmDialog({ title: `Cancelar a venda #${b.dataset.cancel}?`, message: 'A venda sai do faturamento. Se ela tirou itens do baú, eles voltam para o baú.', confirmLabel: 'Cancelar venda', danger: true }))) return;
        if (await withLoading(b, () => ctx.api.post(`${ctx.base}/sales/${b.dataset.cancel}/cancel`), { success: 'Venda cancelada' })) load(data.page);
      };
    };
    $('#range', body).addEventListener('change', (e) => { f.range = e.target.value; $('#dates', body).classList.toggle('hidden', f.range !== 'custom'); if (f.range !== 'custom') load(); });
    $$('#from, #to', body).forEach((i) => i.addEventListener('change', () => { f.from = $('#from', body).value; f.to = $('#to', body).value; load(); }));
    $('#status', body).addEventListener('change', (e) => { f.status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { f.search = e.target.value.trim(); load(); }));
    $('#csv', body).addEventListener('click', () => { window.location.href = `/api${ctx.base}/sales/export${qs({ status: f.status, search: f.search, ...params() })}`; });
    $('#new', body).addEventListener('click', () => newSaleDialog(() => load()));
    ctx.on('sales:updated', () => load());
    await load();
  }

  // ───────────── Configurar ─────────────
  async function setupView() {
    const [s, st, chestOn] = await Promise.all([ctx.settings('sales'), ctx.api.get(`${ctx.base}/sales${qs({ range: 'today' })}`), Promise.resolve(ctx.guild.features?.chest === true)]);
    let products = (s.products || []).map((p) => ({ ...p }));
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Tabela de produtos e preços</h3><p class="muted small">Aparecem como lista na hora de vender. Preço por unidade (0 = a pessoa digita o valor). Até 24 produtos.</p></div>
        <button class="btn btn-ghost" id="addP">${ic('plus')} Produto</button></div><div class="card-body" id="products"></div></div>
      <div class="card"><div class="card-head"><div><h3>Regras</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Moeda</label><input class="input" id="currency" maxlength="8" value="${s.currency}"><span class="help">Ex.: $, R$, US$</span></div>
        <div class="field"><label>Comissão do vendedor (%)</label><input class="input" id="commissionPercent" type="number" min="0" max="100" step="0.5" value="${s.commissionPercent}"></div>
        <div class="field"><label>Quem pode vender</label><div id="allowedRoles"></div><span class="help">Vazio = todo mundo.</span></div>
        <div class="field"><label>Gerência de vendas</label><div id="managerRoles"></div><span class="help">Pode cancelar qualquer venda.</span></div>
        <div class="field"><label>Canal de registros</label><div id="logChannel"></div><span class="help">Cada venda aparece aqui, com o botão para cancelar.</span></div>
      </div>
      ${toggleRow('allowCustomProduct', s.allowCustomProduct, 'Deixar vender produto fora da tabela', 'Aparece a opção "Outro" para escrever o nome.')}
      ${toggleRow('requireBuyer', s.requireBuyer, 'Comprador obrigatório', 'Quem vende precisa dizer para quem vendeu.')}
      ${toggleRow('requireValue', s.requireValue, 'Valor obrigatório', 'Quem vende precisa digitar o valor, mesmo com preço na tabela.')}
      ${toggleRow('useChest', s.useChest, 'Tirar do baú ao vender', chestOn ? 'A quantidade vendida sai do estoque do baú. Se cancelar, volta.' : 'Precisa do Baú ligado.')}
      ${toggleRow('allowWithoutStock', s.allowWithoutStock, 'Deixar vender sem estoque no baú', 'Desligado, o bot recusa a venda quando não tem o produto no baú.')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Mensagem de vendas</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar mensagem' : 'Publicar mensagem'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Canal</label><div id="panelChannel"></div></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Emoji do botão</label><input class="input" id="buttonEmoji" maxlength="64" value="${s.buttonEmoji}"></div>
      </div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);

    const box = $('#products', body);
    const sync = () => { $$('[data-p]', box).forEach((row) => { const p = products[Number(row.dataset.p)]; p.emoji = $('[data-k=emoji]', row).value.trim(); p.name = $('[data-k=name]', row).value.trim(); p.price = Math.max(0, Math.round(Number($('[data-k=price]', row).value) || 0)); }); };
    const draw = () => {
      box.innerHTML = products.length ? String(html`${products.map((p, i) => html`<div class="row-item" data-p="${i}">
        <input class="input" data-k="emoji" style="width:70px" maxlength="64" value="${p.emoji || ''}" placeholder="Emoji">
        <input class="input" data-k="name" style="flex:1" maxlength="60" value="${p.name}" placeholder="Ex.: Pistola, Colete, Lockpick">
        <label class="small subtle">Preço</label><input class="input" data-k="price" type="number" min="0" style="width:140px" value="${p.price || 0}">
        <button class="btn btn-ghost btn-sm" data-del title="Remover">${ic('trash')}</button></div>`)}`) : String(emptyState('Sem tabela: quem vende escreve o produto e o valor.', 'tag'));
    };
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (!b) return; sync(); products.splice(Number(b.closest('[data-p]').dataset.p), 1); draw(); });
    $('#addP', body).addEventListener('click', () => { sync(); if (products.length >= 24) return notify.warning('Máximo de 24 produtos.'); products.push({ name: '', emoji: '', price: 0 }); draw(); });
    draw();

    const pick = {
      allowedRoles: mount(body, '#allowedRoles', await rolePicker(ctx, s.allowedRoles)),
      managerRoles: mount(body, '#managerRoles', await rolePicker(ctx, s.managerRoles)),
      logChannel: mount(body, '#logChannel', await channelPicker(ctx, s.logChannel)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
    };
    const editor = await editorFor(ctx, s.panel, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn success">${$('#buttonEmoji', body)?.value || ''} ${$('#buttonLabel', body)?.value || 'Registrar venda'}</span><span class="dc-btn">📊 Minhas vendas</span></div>`,
    });
    $('#editor', body).appendChild(editor.el);
    $$('#buttonLabel, #buttonEmoji', body).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
    const collect = () => {
      sync();
      const flag = (k) => $(`[name=${k}]`, body).checked;
      return {
        ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || (Array.isArray(s[k]) ? [] : null)])),
        products: products.filter((p) => p.name), currency: $('#currency', body).value.trim() || '$',
        commissionPercent: Math.min(100, Math.max(0, Number($('#commissionPercent', body).value) || 0)),
        allowCustomProduct: flag('allowCustomProduct'), requireBuyer: flag('requireBuyer'), requireValue: flag('requireValue'), useChest: flag('useChest'), allowWithoutStock: flag('allowWithoutStock'),
        panel: editor.getValue(), buttonLabel: $('#buttonLabel', body).value.trim() || 'Registrar venda', buttonEmoji: $('#buttonEmoji', body).value.trim(),
      };
    };
    $('#save', body).addEventListener('click', async (e) => {
      if (await withLoading(e.currentTarget, () => ctx.saveSettings('sales', collect()), { success: 'Vendas salvo' })) setupView();
    });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da mensagem.');
      if (!(await withLoading(btn, () => ctx.saveSettings('sales', collect())))) return;
      if (ctx.guild.features?.sales !== true && await confirmDialog({ title: 'Ligar as vendas?', message: 'O registro de vendas está desligado. Quer ligar agora? Desligado, o botão não funciona.', confirmLabel: 'Ligar' })) {
        await ctx.saveSettings('modules', { sales: true }); await ctx.refreshGuild(); drawSwitch();
      }
      if (await withLoading(btn, () => ctx.api.post(`${ctx.base}/sales/publish`), { success: 'Mensagem publicada no Discord' })) setupView();
    });
  }

  const views = { overview: overviewView, history: historyView, setup: setupView };
  const run = (id) => { clearCharts(); return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'overview', label: 'Resumo e ranking' }, { id: 'history', label: 'Histórico' }, { id: 'setup', label: 'Configurar e publicar' }], 'overview', run));
  await run('overview');
}
