import { html, ic, $, $$, notify, withLoading, modal, fmtDate, fmtRelative, fmtNumber, pager, emptyState, debounce, toggleRow, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';
import { lineChart, barChart } from '../components/charts.js';
import { qs } from '../api.js';

const RANGES = { today: 'Hoje', week: 'Esta semana', month: 'Este mês', '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', '90d': 'Últimos 90 dias', all: 'Tudo' };
const STATUS = {
  pending: ['Aguardando pagamento', 'warning'],
  paid: ['Pago', 'info'],
  delivered: ['Entregue', 'success'],
  cancelled: ['Cancelado', 'danger'],
};

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Loja', 'A sua loja no Discord: o cliente escolhe o produto, abre um canal de compra, paga por Pix e manda o comprovante. A equipe confirma e o bot entrega o cargo e a mensagem. Separado das vendas da facção.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const charts = [];
  const clearCharts = () => charts.splice(0).forEach((c) => c?.destroy());
  ctx.onCleanup(clearCharts);
  let currency = 'R$';
  const money = (v) => `${currency} ${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const badge = (s) => { const [l, c] = STATUS[s] || [s, '']; return html`<span class="badge ${c}">${l}</span>`; };

  const drawSwitch = () => {
    const on = ctx.guild.features?.store === true;
    $('#switch', root).innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow('module-store', on, `Loja ${on ? 'aberta' : 'fechada'}`, 'Fechada, o menu de compra no Discord avisa que a loja está fechada.')}</div></div>`);
    $('[name=module-store]', root).addEventListener('change', async (e) => {
      try { await ctx.saveSettings('modules', { store: e.target.checked }); await ctx.refreshGuild(); drawSwitch(); } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  drawSwitch();

  async function decide(id, status, btn, done) {
    const texts = {
      paid: ['Confirmar o pagamento?', 'O cliente recebe os cargos do produto e a mensagem de entrega na DM. O estoque diminui.', 'Confirmar pagamento'],
      delivered: ['Marcar como entregue?', 'Use quando você já entregou o produto ao cliente.', 'Marcar entregue'],
      cancelled: ['Cancelar o pedido?', 'O pedido sai da lista de pendentes. Se já estava pago, o estoque volta.', 'Cancelar pedido'],
    };
    const [title, message, confirmLabel] = texts[status];
    if (!(await confirmDialog({ title: `${title} (#${id})`, message, confirmLabel, danger: status === 'cancelled' }))) return;
    if (await withLoading(btn, () => ctx.api.post(`${ctx.base}/store/orders/${id}/decide`, { status }), { success: 'Pedido atualizado' })) done?.();
  }

  // ───────────── Resumo ─────────────
  async function overviewView() {
    let range = '30d';
    body.innerHTML = String(html`<div id="problems"></div><div class="grid grid-4" id="cards" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div><h3>Faturamento por dia</h3><p class="muted small" id="rangeInfo"></p></div>
        <select class="select" id="range" style="width:auto">${Object.entries(RANGES).map(([k, l]) => html`<option value="${k}" ${k === range ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="card-body"><div class="chart-wrap"><canvas id="c-rev"></canvas></div></div></div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><div><h3>Pedidos pagos por dia</h3></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-count"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>Resumo do período</h3></div></div><div class="card-body" id="rangeBox"></div></div>
      </div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><div><h3>Produtos mais vendidos</h3></div></div><div class="card-body" id="products"></div></div>
        <div class="card"><div class="card-head"><div><h3>Estoque</h3></div></div><div class="card-body" id="stock"></div></div>
      </div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><div><h3>Melhores clientes</h3></div></div><div class="card-body" id="customers"></div></div>
        <div class="card"><div class="card-head"><div><h3>Atendimento da equipe</h3></div></div><div class="card-body" id="staff"></div></div>
      </div>`);
    const card = (label, sum, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${money(sum.revenue)}</div><div class="subtle small">${fmtNumber(sum.count)} pedido(s) pago(s)</div></div>`;
    const table = (rows, cols, empty, iconName) => (rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th>${cols.map((c) => html`<th>${c[0]}</th>`)}</tr></thead><tbody>
      ${rows.map((r, i) => html`<tr><td>${i + 1}</td>${cols.map((c) => html`<td>${c[1](r)}</td>`)}</tr>`)}</tbody></table></div>` : emptyState(empty, iconName));
    const load = async () => {
      const d = await ctx.api.get(`${ctx.base}/store${qs({ range })}`);
      currency = d.currency || 'R$';
      clearCharts();
      $('#problems', body).innerHTML = d.problems.length ? String(html`<div class="callout warning" style="margin-bottom:18px"><div><strong>Falta configurar a loja:</strong><ul style="margin:6px 0 0 18px">${d.problems.map((p) => html`<li>${p}</li>`)}</ul><span class="small">Vá na aba <strong>Configurar e publicar</strong>.</span></div></div>`) : '';
      $('#cards', body).innerHTML = String(html`${card('Hoje', d.cards.today, 'clock')}${card('Este mês', d.cards.month, 'activity', 'success')}${card(RANGES[range], d.cards.range, 'star')}
        <div class="card stat"><div class="stat-icon warning">${ic('inbox')}</div><div class="label">Aguardando pagamento</div><div class="value">${fmtNumber(d.pendingNow)}</div><div class="subtle small">pedidos abertos agora</div></div>`);
      $('#rangeInfo', body).textContent = `${RANGES[range]} · gráfico mostra até 92 dias`;
      const rg = d.cards.range;
      $('#rangeBox', body).innerHTML = String(html`<div class="kv">
        <div><span class="muted">Faturamento</span><strong>${money(rg.revenue)}</strong></div>
        <div><span class="muted">Pedidos pagos</span><strong>${fmtNumber(rg.count)}</strong></div>
        <div><span class="muted">Itens vendidos</span><strong>${fmtNumber(rg.items)}</strong></div>
        <div><span class="muted">Ticket médio</span><strong>${money(rg.average)}</strong></div>
        <div><span class="muted">Clientes</span><strong>${fmtNumber(rg.customers)}</strong></div>
        <div><span class="muted">Pedidos criados</span><strong>${fmtNumber(rg.orders)}</strong></div>
        <div><span class="muted">Conversão (pagos ÷ criados)</span><strong>${rg.conversion}%</strong></div>
        <div><span class="muted">Cancelados</span><strong>${fmtNumber(rg.cancelled)}</strong></div></div>`);
      charts.push(lineChart($('#c-rev', body), d.series, [{ key: 'revenue', label: `Faturamento (${currency})`, color: '#22c55e' }]));
      charts.push(barChart($('#c-count', body), d.series, [{ key: 'count', label: 'Pedidos pagos', color: '#38bdf8' }]));
      $('#products', body).innerHTML = String(table(d.products, [['Produto', (r) => html`<strong>${r.product}</strong>`], ['Pedidos', (r) => fmtNumber(r.count)], ['Qtd.', (r) => fmtNumber(r.items)], ['Faturamento', (r) => money(r.revenue)]], 'Nenhuma venda nesse período.', 'layers'));
      $('#stock', body).innerHTML = d.stock.length ? String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Produto</th><th>Preço</th><th>Estoque</th><th></th></tr></thead><tbody>
        ${d.stock.map((p) => html`<tr><td>${p.emoji || ''} <strong>${p.name}</strong></td><td>${money(p.price)}</td>
          <td>${p.stock === null ? html`<span class="subtle">Ilimitado</span>` : p.stock > 0 ? fmtNumber(p.stock) : html`<span class="badge danger">Esgotado</span>`}</td>
          <td>${p.enabled ? html`<span class="badge success">À venda</span>` : html`<span class="badge">Pausado</span>`}</td></tr>`)}</tbody></table></div>`) : String(emptyState('Nenhum produto cadastrado.', 'tag'));
      $('#customers', body).innerHTML = String(table(d.customers, [['Cliente', (r) => html`<strong>${r.user_tag || r.user_id}</strong><div class="subtle small">última ${fmtRelative(r.last_at)}</div>`], ['Pedidos', (r) => fmtNumber(r.count)], ['Gastou', (r) => html`<strong>${money(r.revenue)}</strong>`]], 'Nenhum cliente nesse período.', 'users'));
      $('#staff', body).innerHTML = String(table(d.staff, [['Atendente', (r) => html`<strong>${r.user_tag || r.user_id}</strong>`], ['Pedidos confirmados', (r) => fmtNumber(r.count)], ['Valor', (r) => money(r.revenue)]], 'Ninguém confirmou pedidos nesse período.', 'users'));
    };
    $('#range', body).addEventListener('change', (e) => { range = e.target.value; load(); });
    ctx.on('store:updated', () => load());
    await load();
  }

  // ───────────── Pedidos ─────────────
  async function ordersView() {
    const f = { range: '30d', status: '', search: '', from: '', to: '' };
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group" style="flex-wrap:wrap">
        <select class="select" id="range" style="width:auto">${Object.entries(RANGES).map(([k, l]) => html`<option value="${k}" ${k === f.range ? 'selected' : ''}>${l}</option>`)}<option value="custom">Escolher datas…</option></select>
        <span id="dates" class="hidden"><input class="input" type="date" id="from" style="width:auto"> até <input class="input" type="date" id="to" style="width:auto"></span>
        <select class="select" id="status" style="width:auto"><option value="">Todos</option>${Object.entries(STATUS).map(([k, [l]]) => html`<option value="${k}">${l}</option>`)}</select>
        <input class="input" id="search" placeholder="Buscar cliente ou produto" style="width:260px"></div>
        <button class="btn btn-ghost" id="csv">${ic('download')} Baixar planilha</button></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const params = () => (f.range === 'custom' ? { from: f.from, to: f.to } : { range: f.range });
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/store/orders${qs({ page, status: f.status, search: f.search, ...params() })}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhum pedido encontrado.', 'inbox')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Cliente</th><th>Produto</th><th>Total</th><th>Situação</th><th>Comprovante</th><th>Quando</th><th></th></tr></thead><tbody>
        ${data.rows.map((o) => html`<tr><td>${o.id}</td><td><strong>${o.user_tag || o.user_id}</strong><div class="subtle small">${o.user_id}</div></td>
          <td>${o.quantity > 1 ? `${fmtNumber(o.quantity)}x ` : ''}${o.product}${o.note ? html`<div class="subtle small">${o.note}</div>` : ''}</td>
          <td><strong>${money(o.total)}</strong></td>
          <td>${badge(o.status)}${o.handled_tag ? html`<div class="subtle small">${o.handled_tag}</div>` : ''}</td>
          <td>${o.proof_url ? html`<a href="${o.proof_url}" target="_blank" rel="noopener">${ic('external')} Ver</a>` : html`<span class="subtle">—</span>`}</td>
          <td title="${fmtDate(o.created_at)}">${fmtRelative(o.created_at)}</td>
          <td class="actions">${o.channel_id && o.status !== 'cancelled' ? html`<a class="btn btn-ghost btn-xs" href="https://discord.com/channels/${ctx.guildId}/${o.channel_id}" target="_blank" rel="noopener" title="Abrir o canal do pedido">${ic('external')}</a>` : ''}
            ${o.status === 'pending' ? html`<button class="btn btn-primary btn-xs" data-act="paid" data-id="${o.id}">${ic('check')} Pago</button>` : ''}
            ${o.status === 'paid' ? html`<button class="btn btn-ghost btn-xs" data-act="delivered" data-id="${o.id}">${ic('send')} Entregue</button>` : ''}
            ${o.status !== 'cancelled' && o.status !== 'delivered' ? html`<button class="btn btn-ghost btn-xs" data-act="cancelled" data-id="${o.id}" title="Cancelar">${ic('x')}</button>` : ''}</td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = (ev) => {
        const b = ev.target.closest('[data-act]');
        if (b) decide(b.dataset.id, b.dataset.act, b, () => load(data.page));
      };
    };
    $('#range', body).addEventListener('change', (e) => { f.range = e.target.value; $('#dates', body).classList.toggle('hidden', f.range !== 'custom'); if (f.range !== 'custom') load(); });
    $$('#from, #to', body).forEach((i) => i.addEventListener('change', () => { f.from = $('#from', body).value; f.to = $('#to', body).value; load(); }));
    $('#status', body).addEventListener('change', (e) => { f.status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { f.search = e.target.value.trim(); load(); }));
    $('#csv', body).addEventListener('click', () => { window.location.href = `/api${ctx.base}/store/export${qs({ status: f.status, search: f.search, ...params() })}`; });
    ctx.on('store:updated', () => load());
    await load();
  }

  // ───────────── Configurar ─────────────
  async function productDialog(p, onSave) {
    const roles = await rolePicker(ctx, p.roles || [], { manageableOnly: true });
    const m = modal({
      title: p.name ? `Produto: ${p.name}` : 'Novo produto',
      size: 'lg',
      body: html`<div class="form-grid">
        <div class="field"><label>Nome</label><input class="input" id="p-name" maxlength="80" value="${p.name || ''}" placeholder="Ex.: VIP Ouro"></div>
        <div class="field"><label>Emoji (opcional)</label><input class="input" id="p-emoji" maxlength="64" value="${p.emoji || ''}" placeholder="Ex.: 👑"></div>
        <div class="field"><label>Preço (${currency})</label><input class="input" id="p-price" type="number" min="0" step="0.01" value="${p.price ?? 0}"></div>
        <div class="field"><label>Estoque</label><input class="input" id="p-stock" type="number" min="0" value="${p.stock ?? ''}" placeholder="Vazio = ilimitado"></div>
        <div class="field"><label>Quantidade máxima por pedido</label><input class="input" id="p-max" type="number" min="1" max="1000" value="${p.maxQuantity || 1}"><span class="help">1 = o cliente não escolhe quantidade.</span></div>
        <div class="field"><label>Cargos entregues ao pagar</label><div id="p-roles"></div></div>
        <div class="field full"><label>Descrição (aparece no menu)</label><input class="input" id="p-desc" maxlength="100" value="${p.description || ''}" placeholder="Ex.: 30 dias de VIP"></div>
        <div class="field"><label>Entrega de bot DRN</label><select class="input" id="p-botplan">
          ${[['', 'Automático (pelo nome do produto)'], ['none', 'Não entrega bot'], ['basic', 'Plano Basic'], ['pro', 'Plano Pro'], ['premium', 'Plano Premium'], ['exclusive', 'Plano Exclusive'], ['chatbot', 'Bot de atendimento (site, WhatsApp, Instagram)']].map(([v, l]) => html`<option value="${v}" ${(p.botPlan || '') === v ? 'selected' : ''}>${l}</option>`)}
        </select><span class="help">Automático: se o nome tiver Basic, Pro, Premium ou Exclusive (bot DRN) ou "atendimento" (bot de atendimento), o bot é entregue sozinho depois do pagamento (só no servidor do dono do bot).</span></div>
        <div class="field"><label>Dias de validade do bot</label><input class="input" id="p-botdays" type="number" min="1" max="3650" value="${p.botDays || 30}"><span class="help">Comprar de novo soma mais dias.</span></div>
        <div class="field full"><label>Mensagem de entrega (enviada na DM ao confirmar o pagamento)</label><textarea class="input" id="p-delivery" rows="4" maxlength="1800" placeholder="Ex.: Obrigado, {user}! Seu {product} foi ativado.">${p.delivery || ''}</textarea><span class="help">Use {user}, {product}, {quantity} e {order}. Pode colocar link de download, chave, instruções...</span></div>
      </div>${toggleRow('p-enabled', p.enabled !== false, 'À venda', 'Desligado, o produto some do menu da loja.')}`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Salvar produto', class: 'btn-primary', onClick: ({ close, root: r }) => {
          const name = $('#p-name', r).value.trim();
          if (!name) return notify.warning('Dê um nome ao produto.');
          const stockRaw = $('#p-stock', r).value.trim();
          onSave({
            name, emoji: $('#p-emoji', r).value.trim(), price: Math.max(0, Math.round((Number($('#p-price', r).value) || 0) * 100) / 100),
            description: $('#p-desc', r).value.trim(), stock: stockRaw === '' ? null : Math.max(0, Math.floor(Number(stockRaw) || 0)),
            maxQuantity: Math.min(1000, Math.max(1, Math.floor(Number($('#p-max', r).value) || 1))), roles: (roles.getValue() || []).slice(0, 5),
            delivery: $('#p-delivery', r).value.trim(), enabled: $('[name=p-enabled]', r).checked,
            botPlan: $('#p-botplan', r).value || null, botDays: Math.min(3650, Math.max(1, Math.floor(Number($('#p-botdays', r).value) || 30))),
          });
          close();
        },
      }],
    });
    $('#p-roles', m.root).appendChild(roles.el);
  }

  async function setupView() {
    const [s, st, pix] = await Promise.all([ctx.settings('store'), ctx.api.get(`${ctx.base}/store${qs({ range: 'today' })}`), ctx.api.get(`${ctx.base}/store/pix`).catch(() => ({ configured: false, denied: true }))]);
    currency = s.currency || 'R$';
    let products = (s.products || []).map((p) => ({ ...p }));
    body.innerHTML = String(html`<div id="problems"></div>
      <div class="card"><div class="card-head"><div><h3>Produtos</h3><p class="muted small">Até 25 produtos. Cada um pode entregar cargos e uma mensagem na DM quando o pagamento é confirmado.</p></div>
        <div class="btn-group"><button class="btn btn-ghost" id="addCb" title="Cria o produto já pronto para vender bots de atendimento">${ic('message')} Plano de atendimento</button><button class="btn btn-primary" id="addP">${ic('plus')} Produto</button></div></div><div class="card-body" id="products"></div></div>
      <div class="card"><div class="card-head"><div><h3>Pix automático (Mercado Pago)</h3><p class="muted small">O bot gera o QR Code com o valor certo e confirma o pagamento sozinho, sem ninguém conferir comprovante.</p></div>
        <span class="badge ${pix.configured ? 'success' : ''}">${pix.configured ? 'Conectado' : 'Não conectado'}</span></div><div class="card-body">
        ${toggleRow('pixAuto', !!s.pixAuto, 'Usar Pix automático', 'Ligado, cada pedido recebe um Pix do Mercado Pago. Se der algum problema, o cliente ainda pode mandar comprovante.')}
        <div id="pix-box" style="margin-top:12px"></div>
        <div class="form-grid" style="margin-top:12px"><div class="field"><label>Tempo para pagar (minutos)</label><input class="input" id="pixMinutes" type="number" min="10" max="1440" value="${s.pixMinutes || 30}"><span class="help">Depois disso o Pix vence e o cliente pode gerar outro.</span></div></div>
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Pix manual</h3><p class="muted small">Usado quando o Pix automático está desligado: o cliente paga na sua chave e manda o comprovante.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Chave Pix</label><input class="input" id="pixKey" maxlength="120" value="${s.pixKey}" placeholder="E-mail, CPF/CNPJ, celular ou chave aleatória"></div>
        <div class="field"><label>Nome de quem recebe</label><input class="input" id="pixName" maxlength="80" value="${s.pixName}" placeholder="Aparece para o cliente conferir"></div>
        <div class="field"><label>Moeda</label><input class="input" id="currency" maxlength="8" value="${s.currency}"></div>
        <div class="field full"><label>Instruções de pagamento</label><textarea class="input" id="instructions" rows="3" maxlength="1500">${s.instructions}</textarea></div>
      </div></div></div>
      <div class="card"><div class="card-head"><div><h3>Atendimento</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Equipe da loja</label><div id="staffRoles"></div><span class="help">Vê os canais de compra e confirma os pagamentos.</span></div>
        <div class="field"><label>Categoria dos canais de compra</label><div id="category"></div></div>
        <div class="field"><label>Nome do canal</label><input class="input" id="channelName" maxlength="60" value="${s.channelName}"><span class="help">Use {user} e {number}.</span></div>
        <div class="field"><label>Pedidos abertos por cliente</label><input class="input" id="maxOpenPerUser" type="number" min="1" max="5" value="${s.maxOpenPerUser}"></div>
        <div class="field"><label>Cargo de cliente</label><div id="customerRoles"></div><span class="help">Dado a quem compra qualquer produto.</span></div>
        <div class="field"><label>Canal de registros</label><div id="logChannel"></div><span class="help">Cada pedido novo, pago ou cancelado aparece aqui.</span></div>
      </div></div></div>
      <div class="card"><div class="card-head"><div><h3>Vitrine da loja</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar vitrine' : 'Publicar vitrine'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px"><div class="field"><label>Canal da loja</label><div id="panelChannel"></div></div></div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);

    const drawPix = (info) => {
      $('#pix-box', body).innerHTML = String(info.denied ? html`<div class="callout">Só administradores do servidor podem conectar o Mercado Pago.</div>`
        : info.configured ? html`<div class="callout success" style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div>Conta <strong>${info.account || 'Mercado Pago'}</strong> conectada (chave terminando em ${info.last4 || '????'}).${info.test ? html` <span class="badge warning">Chave de teste</span>` : ''}</div>
            <div class="btn-group"><button class="btn btn-ghost btn-sm" id="pix-change">Trocar chave</button><button class="btn btn-ghost btn-sm danger-text" id="pix-remove">${ic('trash')} Desconectar</button></div></div>`
        : html`<div class="field"><label>Access Token do Mercado Pago</label><div style="display:flex;gap:8px"><input class="input" id="pix-token" type="password" autocomplete="off" placeholder="APP_USR-..." style="flex:1"><button class="btn btn-primary" id="pix-save">${ic('check')} Conectar</button></div>
            <span class="help">No Mercado Pago: <strong>Seu negócio → Configurações → Credenciais</strong> (ou mercadopago.com.br/developers → Suas integrações → Credenciais de produção). Copie o <strong>Access Token</strong>. Ele fica guardado criptografado e não aparece de novo.</span></div>`);
      $('#pix-save', body)?.addEventListener('click', async (e) => {
        const token = $('#pix-token', body).value.trim();
        if (!token) return notify.warning('Cole o Access Token.');
        const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/store/pix`, { token }), { success: 'Mercado Pago conectado!' });
        if (r) drawPix(r);
      });
      $('#pix-change', body)?.addEventListener('click', () => drawPix({ configured: false }));
      $('#pix-remove', body)?.addEventListener('click', async (e) => {
        if (!await confirmDialog({ title: 'Desconectar o Mercado Pago?', message: 'Os pedidos novos voltam a usar o Pix manual (chave + comprovante).', confirmLabel: 'Desconectar', danger: true })) return;
        const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/store/pix/remove`, {}), { success: 'Desconectado' });
        if (r) drawPix(r);
      });
    };
    drawPix(pix);
    const drawProblems = (list) => { $('#problems', body).innerHTML = list.length ? String(html`<div class="callout warning" style="margin-bottom:18px"><div><strong>Falta configurar:</strong><ul style="margin:6px 0 0 18px">${list.map((p) => html`<li>${p}</li>`)}</ul></div></div>`) : ''; };
    drawProblems(st.problems);
    const box = $('#products', body);
    const draw = () => {
      box.innerHTML = products.length ? String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Produto</th><th>Preço</th><th>Estoque</th><th>Máx./pedido</th><th>Entrega</th><th></th></tr></thead><tbody>
        ${products.map((p, i) => html`<tr><td>${p.emoji || ''} <strong>${p.name}</strong>${p.enabled === false ? html` <span class="badge">Pausado</span>` : ''}<div class="subtle small">${p.description || ''}</div></td>
          <td>${money(p.price)}</td><td>${p.stock === null || p.stock === undefined ? html`<span class="subtle">Ilimitado</span>` : fmtNumber(p.stock)}</td><td>${p.maxQuantity || 1}</td>
          <td class="small">${(p.roles || []).length ? `${p.roles.length} cargo(s)` : ''}${(p.roles || []).length && p.delivery ? ' + ' : ''}${p.delivery ? 'mensagem' : ''}${!(p.roles || []).length && !p.delivery ? html`<span class="subtle">Manual</span>` : ''}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-edit="${i}">${ic('edit')} Editar</button><button class="btn btn-ghost btn-xs" data-del="${i}" title="Remover">${ic('trash')}</button></td></tr>`)}
        </tbody></table></div>`) : String(emptyState('Nenhum produto ainda. Clique em "Produto" para cadastrar.', 'tag'));
    };
    box.addEventListener('click', async (e) => {
      const ed = e.target.closest('[data-edit]');
      if (ed) return productDialog(products[Number(ed.dataset.edit)], (np) => { products[Number(ed.dataset.edit)] = np; draw(); });
      const del = e.target.closest('[data-del]');
      if (del && await confirmDialog({ title: `Remover "${products[Number(del.dataset.del)].name}"?`, message: 'Os pedidos antigos continuam no histórico. Lembre de salvar.', confirmLabel: 'Remover', danger: true })) { products.splice(Number(del.dataset.del), 1); draw(); }
    });
    $('#addP', body).addEventListener('click', () => {
      if (products.length >= 25) return notify.warning('Máximo de 25 produtos.');
      productDialog({ enabled: true, maxQuantity: 1, stock: null, price: 0 }, (np) => { products.push(np); draw(); });
    });
    $('#addCb', body).addEventListener('click', () => {
      if (products.length >= 25) return notify.warning('Máximo de 25 produtos.');
      productDialog({
        enabled: true, maxQuantity: 12, stock: null, price: 49.9, emoji: '💬', botPlan: 'chatbot', botDays: 30,
        name: 'Bot de atendimento (mensal)',
        description: 'Chat que responde sozinho no site, WhatsApp e Instagram',
      }, (np) => { products.push(np); draw(); notify.success('Produto criado. Clique em Salvar no fim da página.'); });
    });
    draw();

    const pick = {
      staffRoles: mount(body, '#staffRoles', await rolePicker(ctx, s.staffRoles)),
      customerRoles: mount(body, '#customerRoles', await rolePicker(ctx, s.customerRoles, { manageableOnly: true })),
      category: mount(body, '#category', await channelPicker(ctx, s.category, { kind: 'category' })),
      logChannel: mount(body, '#logChannel', await channelPicker(ctx, s.logChannel)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
    };
    const editor = await editorFor(ctx, s.panel, { showButtons: false, extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn" style="flex:1">🛒 Escolha um produto para comprar ▾</span></div>` });
    $('#editor', body).appendChild(editor.el);
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || (Array.isArray(s[k]) ? [] : null)])),
      products, pixAuto: $('[name=pixAuto]', body).checked, pixMinutes: Math.min(1440, Math.max(10, Number($('#pixMinutes', body).value) || 30)), pixKey: $('#pixKey', body).value.trim(), pixName: $('#pixName', body).value.trim(), currency: $('#currency', body).value.trim() || 'R$',
      instructions: $('#instructions', body).value.trim(), channelName: $('#channelName', body).value.trim() || 'compra-{user}',
      maxOpenPerUser: Math.min(5, Math.max(1, Number($('#maxOpenPerUser', body).value) || 1)), panel: editor.getValue(),
    });
    $('#save', body).addEventListener('click', async (e) => {
      if (await withLoading(e.currentTarget, () => ctx.saveSettings('store', collect()), { success: 'Loja salva' })) setupView();
    });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da loja.');
      if (!(await withLoading(btn, () => ctx.saveSettings('store', collect())))) return;
      if (ctx.guild.features?.store !== true && await confirmDialog({ title: 'Abrir a loja?', message: 'A loja está fechada. Quer abrir agora? Fechada, o menu de compra não funciona.', confirmLabel: 'Abrir loja' })) {
        await ctx.saveSettings('modules', { store: true }); await ctx.refreshGuild(); drawSwitch();
      }
      if (await withLoading(btn, () => ctx.api.post(`${ctx.base}/store/publish`), { success: 'Vitrine publicada no Discord' })) setupView();
    });
  }

  const views = { overview: overviewView, orders: ordersView, setup: setupView };
  const run = (id) => { clearCharts(); return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'overview', label: 'Resumo' }, { id: 'orders', label: 'Pedidos' }, { id: 'setup', label: 'Configurar e publicar' }], 'overview', run));
  await run('overview');
}
