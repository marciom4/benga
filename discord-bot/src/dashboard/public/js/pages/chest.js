import { html, ic, $, $$, notify, withLoading, modal, fmtDate, fmtRelative, fmtNumber, pager, emptyState, debounce, toggleRow, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';
import { qs } from '../api.js';

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${fmtNumber(value || 0)}</div></div>`;
const TYPES = { in: ['Colocou', 'success'], out: ['Retirou', 'warning'], adjust: ['Correção', ''], sale: ['Venda', 'warning'], cancel: ['Venda cancelada', 'success'] };
const RANGES = { '1d': 'Últimas 24 horas', '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', all: 'Tudo' };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Baú', 'Os membros registram no Discord o que colocaram e o que tiraram do baú. O bot mantém o estoque de cada produto e o histórico de quem mexeu.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  const drawSwitch = () => {
    const on = ctx.guild.features?.chest === true;
    $('#switch', root).innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow('module-chest', on, `Baú ${on ? 'ligado' : 'desligado'}`, 'Desligado, os botões do baú no Discord avisam que está desligado.')}</div></div>`);
    $('[name=module-chest]', root).addEventListener('change', async (e) => {
      try { await ctx.saveSettings('modules', { chest: e.target.checked }); await ctx.refreshGuild(); drawSwitch(); } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  drawSwitch();

  /** Janela para colocar, retirar ou corrigir. */
  function moveDialog(type, name = '', onDone) {
    const titles = { in: 'Colocar no baú', out: 'Retirar do baú', adjust: 'Corrigir estoque' };
    const m = modal({
      title: titles[type],
      body: html`<div class="form-grid">
        <div class="field"><label>Produto</label><input class="input" id="mv-name" maxlength="60" value="${name}" placeholder="Ex.: Pistola, Colete, Dinheiro sujo"></div>
        <div class="field"><label>${type === 'adjust' ? 'Quantidade certa no baú' : 'Quantidade'}</label><input class="input" id="mv-qty" type="number" min="${type === 'adjust' ? 0 : 1}" value="${type === 'adjust' ? '' : 1}"></div>
        <div class="field" style="grid-column:1/-1"><label>Observação (opcional)</label><input class="input" id="mv-note" maxlength="200" placeholder="${type === 'adjust' ? 'Ex.: contagem do dia' : 'Ex.: para a ação de hoje'}"></div></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Salvar', class: 'btn-primary', onClick: async ({ close, button, root: r }) => {
          const payload = { type, name: $('#mv-name', r).value.trim(), quantity: Number($('#mv-qty', r).value), note: $('#mv-note', r).value.trim() };
          if (!payload.name) return notify.warning('Escreva o nome do produto.');
          const res = await withLoading(button, () => ctx.api.post(`${ctx.base}/chest/move`, payload), { success: 'Baú atualizado' });
          if (res) { close(); onDone?.(); }
        },
      }],
    });
    return m;
  }

  // ───────────── Estoque ─────────────
  async function stockView() {
    let range = '7d';
    let search = '';
    body.innerHTML = String(html`<div class="grid grid-4" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div><h3>Estoque</h3><p class="muted small">O que tem no baú agora.</p></div>
        <div class="btn-group"><input class="input" id="search" placeholder="Buscar produto" style="width:200px">
          <button class="btn btn-primary" data-new="in">${ic('plus')} Colocar</button><button class="btn btn-ghost" data-new="out">Retirar</button></div></div>
        <div class="card-body" id="stock"></div></div>
      <div class="card"><div class="card-head"><div><h3>Quem mais mexeu no baú</h3></div>
        <select class="select" id="range" style="width:auto">${Object.entries(RANGES).map(([k, l]) => html`<option value="${k}" ${k === range ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="card-body" id="members"></div></div>`);

    let data;
    const drawStock = () => {
      const box = $('#stock', body);
      const items = data.items.filter((i) => !search || i.name.toLowerCase().includes(search.toLowerCase()));
      if (!items.length) { box.innerHTML = String(emptyState(data.items.length ? 'Nenhum produto com esse nome.' : 'O baú está vazio. Quando alguém registrar no Discord, os produtos aparecem aqui.', 'inbox')); return; }
      box.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Produto</th><th>Quantidade</th><th>Última mudança</th><th></th></tr></thead><tbody>
        ${items.map((i) => html`<tr><td><strong>${i.name}</strong></td>
          <td><span class="badge ${i.quantity <= 0 ? 'danger' : 'success'}">${fmtNumber(i.quantity)}</span></td>
          <td title="${fmtDate(i.updated_at)}">${fmtRelative(i.updated_at)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-act="in" data-name="${i.name}" title="Colocar">${ic('plus')}</button>
            <button class="btn btn-ghost btn-xs" data-act="out" data-name="${i.name}" title="Retirar">−</button>
            <button class="btn btn-ghost btn-xs" data-act="adjust" data-name="${i.name}" title="Corrigir estoque">${ic('edit')}</button>
            <button class="btn btn-ghost btn-xs" data-act="rename" data-name="${i.name}" title="Renomear">${ic('tag')}</button>
            ${i.quantity === 0 ? html`<button class="btn btn-ghost btn-xs" data-act="remove" data-name="${i.name}" title="Apagar produto">${ic('trash')}</button>` : ''}</td></tr>`)}
      </tbody></table></div>`);
    };
    const drawMembers = () => {
      const box = $('#members', body);
      if (!data.members.length) { box.innerHTML = String(emptyState('Ninguém mexeu no baú nesse período.', 'users')); return; }
      box.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Colocou</th><th>Retirou</th><th>Registros</th></tr></thead><tbody>
        ${data.members.map((u, i) => html`<tr><td>${i + 1}</td><td><strong>${u.user_tag || u.user_id}</strong><div class="subtle small">${u.user_id}</div></td>
          <td>${fmtNumber(u.put)}</td><td>${fmtNumber(u.took)}</td><td>${fmtNumber(u.moves)}</td></tr>`)}</tbody></table></div>`);
    };
    const load = async () => {
      data = await ctx.api.get(`${ctx.base}/chest${qs({ range })}`);
      const inStock = data.items.filter((i) => i.quantity > 0).length;
      $('#counts', body).innerHTML = String(html`${statCard('Produtos no baú', inStock, 'inbox')}${statCard('Unidades no total', data.totalUnits, 'layers')}${statCard('Produtos zerados', data.items.length - inStock, 'x', 'warning')}${statCard('Membros que mexeram', data.members.length, 'users', 'success')}`);
      drawStock(); drawMembers();
    };
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); drawStock(); }, 150));
    $('#range', body).addEventListener('change', (e) => { range = e.target.value; load(); });
    body.addEventListener('click', async (e) => {
      const nb = e.target.closest('[data-new]');
      if (nb) return moveDialog(nb.dataset.new, '', load);
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const { act, name } = b.dataset;
      if (['in', 'out', 'adjust'].includes(act)) return moveDialog(act, name, load);
      if (act === 'rename') {
        modal({
          title: `Renomear ${name}`,
          body: html`<div class="field"><label>Novo nome</label><input class="input" id="rn" maxlength="60" value="${name}"><span class="help">Se já existir um produto com esse nome, os dois são juntados.</span></div>`,
          actions: [{ label: 'Cancelar' }, { label: 'Renomear', class: 'btn-primary', onClick: async ({ close, button, root: r }) => {
            if (await withLoading(button, () => ctx.api.post(`${ctx.base}/chest/rename`, { from: name, to: $('#rn', r).value.trim() }), { success: 'Produto renomeado' })) { close(); load(); }
          } }],
        });
        return;
      }
      if (act === 'remove' && await confirmDialog({ title: 'Apagar produto?', message: `"${name}" sai da lista do estoque. O histórico continua salvo.`, confirmLabel: 'Apagar', danger: true })) {
        if (await withLoading(b, () => ctx.api.post(`${ctx.base}/chest/remove`, { name }), { success: 'Produto apagado' })) load();
      }
    });
    ctx.on('chest:updated', () => load());
    await load();
  }

  // ───────────── Histórico ─────────────
  async function historyView() {
    let type = '';
    let search = '';
    let range = 'all';
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="type" style="width:auto"><option value="">Tudo</option>${Object.entries(TYPES).map(([k, [l]]) => html`<option value="${k}">${l}</option>`)}</select>
        <select class="select" id="range" style="width:auto">${Object.entries(RANGES).map(([k, l]) => html`<option value="${k}" ${k === range ? 'selected' : ''}>${l}</option>`)}</select>
        <input class="input" id="search" placeholder="Buscar por membro, ID ou produto" style="width:280px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/chest/moves${qs({ page, type, search, range: range === 'all' ? '' : range })}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhum registro encontrado.', 'history')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Quem</th><th>O quê</th><th>Produto</th><th>Quantidade</th><th>Ficou</th><th>Quando</th></tr></thead><tbody>
        ${data.rows.map((m) => { const [l, c] = TYPES[m.type] || [m.type, '']; return html`<tr><td>${m.id}</td>
          <td><strong>${m.user_tag || m.user_id || '—'}</strong>${m.user_id ? html`<div class="subtle small">${m.user_id}</div>` : ''}</td>
          <td><span class="badge ${c}">${l}</span>${m.sale_id ? html`<div class="subtle small">venda #${m.sale_id}</div>` : ''}</td>
          <td>${m.item}${m.note ? html`<div class="subtle small">${m.note}</div>` : ''}</td>
          <td><strong>${m.quantity > 0 ? '+' : ''}${fmtNumber(m.quantity)}</strong></td><td>${fmtNumber(m.balance)}</td>
          <td title="${fmtDate(m.created_at)}">${fmtRelative(m.created_at)}</td></tr>`; })}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
    };
    $('#type', body).addEventListener('change', (e) => { type = e.target.value; load(); });
    $('#range', body).addEventListener('change', (e) => { range = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('chest:updated', () => load());
    await load();
  }

  // ───────────── Configurar ─────────────
  async function setupView() {
    const [s, st] = await Promise.all([ctx.settings('chest'), ctx.api.get(`${ctx.base}/chest`)]);
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Quem pode usar</h3><p class="muted small">Deixe vazio para liberar para todo mundo.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Quem pode colocar</label><div id="allowedRoles"></div></div>
        <div class="field"><label>Quem pode retirar</label><div id="withdrawRoles"></div><span class="help">Vazio = os mesmos que podem colocar.</span></div>
        <div class="field"><label>Gerência do baú</label><div id="managerRoles"></div><span class="help">Sempre pode colocar e retirar.</span></div>
        <div class="field"><label>Canal de registros</label><div id="logChannel"></div><span class="help">Cada entrada e saída aparece aqui.</span></div>
      </div>
      ${toggleRow('withdrawNeedsNote', s.withdrawNeedsNote, 'Pedir o motivo ao retirar', 'A pessoa precisa dizer para que está tirando.')}
      ${toggleRow('allowNegative', s.allowNegative, 'Deixar retirar mais do que tem', 'Desligado, o bot recusa retirar mais do que o estoque.')}
      ${toggleRow('showStock', s.showStock, 'Mostrar o estoque na mensagem', 'A mensagem do baú no Discord mostra o estoque atualizado.')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Mensagem do baú</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar mensagem' : 'Publicar mensagem'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px"><div class="field"><label>Canal</label><div id="panelChannel"></div></div></div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = {
      allowedRoles: mount(body, '#allowedRoles', await rolePicker(ctx, s.allowedRoles)),
      withdrawRoles: mount(body, '#withdrawRoles', await rolePicker(ctx, s.withdrawRoles)),
      managerRoles: mount(body, '#managerRoles', await rolePicker(ctx, s.managerRoles)),
      logChannel: mount(body, '#logChannel', await channelPicker(ctx, s.logChannel)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
    };
    const editor = await editorFor(ctx, s.panel, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn success">📥 Colocar no baú</span><span class="dc-btn danger">📤 Retirar do baú</span><span class="dc-btn">📋 Últimas movimentações</span></div>`,
    });
    $('#editor', body).appendChild(editor.el);
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || (Array.isArray(s[k]) ? [] : null)])),
      withdrawNeedsNote: $('[name=withdrawNeedsNote]', body).checked, allowNegative: $('[name=allowNegative]', body).checked, showStock: $('[name=showStock]', body).checked,
      panel: editor.getValue(),
    });
    $('#save', body).addEventListener('click', async (e) => {
      if (await withLoading(e.currentTarget, () => ctx.saveSettings('chest', collect()), { success: 'Baú salvo' })) setupView();
    });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da mensagem.');
      if (!(await withLoading(btn, () => ctx.saveSettings('chest', collect())))) return;
      if (ctx.guild.features?.chest !== true && await confirmDialog({ title: 'Ligar o baú?', message: 'O baú está desligado. Quer ligar agora? Desligado, os botões não funcionam.', confirmLabel: 'Ligar' })) {
        await ctx.saveSettings('modules', { chest: true }); await ctx.refreshGuild(); drawSwitch();
      }
      if (await withLoading(btn, () => ctx.api.post(`${ctx.base}/chest/publish`), { success: 'Mensagem publicada no Discord' })) setupView();
    });
  }

  const views = { stock: stockView, history: historyView, setup: setupView };
  const run = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'stock', label: 'Estoque' }, { id: 'history', label: 'Histórico' }, { id: 'setup', label: 'Configurar e publicar' }], 'stock', run));
  await run('stock');
}
