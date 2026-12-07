import { html, ic, $, notify, withLoading, modal, fmtDate, fmtRelative, pager, emptyState, debounce, toggle, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, moduleDisabledNotice } from '../components/common.js';
import { qs } from '../api.js';

export async function render(root, ctx) {
  const TYPES = ctx.guild.meta?.logTypes || {};
  root.innerHTML = String(html`${pageHead('Logs', 'Registro de eventos do servidor e envio para canais específicos por tipo.')}
    ${moduleDisabledNotice(ctx, 'logs', 'Logs')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function viewerView() {
    let type = '';
    let search = '';
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="type" style="width:auto"><option value="">Todos os tipos</option>${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select>
        <input class="input" id="search" placeholder="Buscar texto ou ID de usuário" style="width:280px"></div>
        <span class="pill"><span class="status-dot on"></span> Ao vivo</span></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    let current = { page: 1, rows: [] };
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/logs${qs({ page, type, search })}`);
      current = data;
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhum evento registrado.', 'list')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Tipo</th><th>Resumo</th><th>Autor</th><th>Alvo</th><th>Data</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td><span class="badge">${TYPES[r.type] || r.type}</span></td><td class="truncate" style="max-width:380px" title="${r.summary || ''}">${r.summary || '—'}</td>
          <td class="mono small">${r.actor_id || '—'}</td><td class="mono small">${r.target_id || '—'}</td>
          <td class="nowrap" title="${fmtDate(r.created_at)}">${fmtRelative(r.created_at)}</td><td class="actions"><button class="btn btn-ghost btn-xs" data-view="${r.id}">${ic('eye')}</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
    };
    table.addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]');
      if (!b) return;
      const r = current.rows.find((x) => x.id === Number(b.dataset.view));
      const fields = r.data?.fields || [];
      modal({
        title: TYPES[r.type] || r.type,
        size: 'lg',
        body: html`${r.data?.title ? html`<h4 style="margin-bottom:10px">${r.data.title}</h4>` : ''}<div class="kv"><div><span>Data</span>${fmtDate(r.created_at)}</div><div><span>Resumo</span>${r.summary || '—'}</div>
          ${r.actor_id ? html`<div><span>Autor (ID)</span><span class="mono">${r.actor_id}</span></div>` : ''}${r.target_id ? html`<div><span>Alvo (ID)</span><span class="mono">${r.target_id}</span></div>` : ''}
          ${r.data?.description ? html`<div><span>Detalhes</span><span style="white-space:pre-wrap">${r.data.description}</span></div>` : ''}
          ${fields.map((f) => html`<div><span>${f.name}</span><span style="white-space:pre-wrap">${f.value}</span></div>`)}</div>`,
        actions: [{ label: 'Fechar' }],
      });
    });
    $('#type', body).addEventListener('change', (e) => { type = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('log:new', (entry) => {
      if (!table.isConnected || current.page !== 1 || search || (type && entry.type !== type)) return;
      load(1);
    });
    await load();
  }

  async function configView() {
    const s = await ctx.settings('logs');
    const pickers = {};
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Canais por tipo de evento</h3><p>Escolha onde cada tipo de log é enviado. Eventos sem canal ficam apenas no histórico do painel.</p></div>
        <div class="btn-group"><div id="all" style="min-width:240px"></div><button class="btn btn-ghost btn-sm" id="apply-all">Aplicar a todos</button></div></div>
      <div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>Evento</th><th style="width:90px">Ativo</th><th style="width:340px">Canal</th></tr></thead><tbody>
        ${Object.entries(TYPES).map(([k, l]) => html`<tr data-type="${k}"><td><strong>${l}</strong></td><td>${toggle(`en-${k}`, s.enabled?.[k] !== false)}</td><td><div data-picker="${k}"></div></td></tr>`)}
      </tbody></table></div></div></div>
      <div class="card"><div class="card-head"><div><h3>Filtros</h3><p>Reduza o ruído ignorando canais ou bots.</p></div></div><div class="card-body">
        <div class="field" style="margin-bottom:12px"><label>Canais ignorados (mensagens apagadas/editadas)</label><div id="ignored"></div></div>
        ${toggleRow('ignoreBots', s.ignoreBots, 'Ignorar mensagens de bots', 'Mensagens de bots apagadas ou editadas não geram log.')}
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar configurações de logs</button></div></div>`);
    for (const k of Object.keys(TYPES)) {
      pickers[k] = await channelPicker(ctx, s.channels?.[k] || null, { placeholder: 'Sem canal' });
      $(`[data-picker="${k}"]`, body).replaceWith(pickers[k].el);
    }
    const all = await channelPicker(ctx, null, { placeholder: 'Canal para todos…' });
    $('#all', body).replaceWith(all.el);
    const ignored = await channelPicker(ctx, s.ignoredChannels, { multiple: true, placeholder: 'Nenhum' });
    $('#ignored', body).replaceWith(ignored.el);

    $('#apply-all', body).addEventListener('click', () => {
      const v = all.getValue();
      if (!v) return notify.warning('Selecione um canal primeiro');
      Object.values(pickers).forEach((p) => p.setValue(v));
      return notify.info('Canal aplicado a todos os eventos', 'Clique em Salvar para confirmar.');
    });
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('logs', {
      channels: Object.fromEntries(Object.entries(pickers).map(([k, p]) => [k, p.getValue()])),
      enabled: Object.fromEntries(Object.keys(TYPES).map((k) => [k, $(`[name="en-${k}"]`, body).checked])),
      ignoredChannels: ignored.getValue(),
      ignoreBots: $('[name=ignoreBots]', body).checked,
    }), { success: 'Configurações de logs salvas' }));
  }

  const views = { viewer: viewerView, config: configView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'viewer', label: 'Eventos' }, { id: 'config', label: 'Configuração' }], 'viewer', show));
  await show('viewer');
}
