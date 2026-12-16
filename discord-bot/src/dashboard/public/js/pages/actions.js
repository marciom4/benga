import { html, ic, $, $$, notify, withLoading, fmtDate, fmtRelative, fmtNumber, pager, emptyState, debounce, toggleRow, confirmDialog, modal } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';
import { qs } from '../api.js';

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${value}</div></div>`;
const SIZES = { small: 'Pequena', medium: 'Média', large: 'Grande' };
const STATUS = { open: ['info', 'Em andamento'], won: ['success', 'Vitória'], lost: ['danger', 'Derrota'], cancelled: ['', 'Cancelada'] };
const badge = (s) => html`<span class="badge ${STATUS[s]?.[0] || ''}">${STATUS[s]?.[1] || s}</span>`;
const RANGES = { '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', all: 'Desde o começo' };
const rate = (w, l) => (w + l ? `${Math.round((w / (w + l)) * 100)}%` : '—');

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Ações', 'A equipe registra a ação (pequena, média ou grande), todo mundo entra pelo botão e no fim marca Vitória ou Derrota. O resultado conta para quem estava na ação.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const sizeLabel = (k, cfg) => cfg?.sizes?.[k]?.label || SIZES[k] || k;

  const drawSwitch = () => {
    const on = ctx.guild.features?.actions === true;
    $('#switch', root).innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow('module-actions', on, `Contador de ações ${on ? 'ligado' : 'desligado'}`, 'Desligado, o botão "Registrar ação" avisa que está desligado.')}</div></div>`);
    $('[name=module-actions]', root).addEventListener('change', async (e) => {
      try { await ctx.saveSettings('modules', { actions: e.target.checked }); await ctx.refreshGuild(); drawSwitch(); } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  drawSwitch();

  // ───────────── Placar ─────────────
  async function statsView() {
    let range = '30d';
    const cfg = await ctx.settings('actions');
    body.innerHTML = String(html`<div class="btn-group" style="margin-bottom:14px"><select class="select" id="range" style="width:auto">${Object.entries(RANGES).map(([k, l]) => html`<option value="${k}" ${k === range ? 'selected' : ''}>${l}</option>`)}</select></div>
      <div class="grid grid-4" id="counts" style="margin-bottom:18px"></div><div class="grid grid-3" id="sizes" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div><h3>Ranking da equipe</h3><p class="muted small">Ações encerradas (vitória ou derrota) em que a pessoa estava.</p></div></div><div class="card-body" id="table"></div></div>`);
    const load = async () => {
      const st = await ctx.api.get(`${ctx.base}/actions/status${qs({ range })}`);
      const s = st.summary;
      $('#counts', body).innerHTML = String(html`${statCard('Ações', fmtNumber(s.total), 'zap')}${statCard('Vitórias', fmtNumber(s.won), 'check', 'success')}${statCard('Derrotas', fmtNumber(s.lost), 'x', 'danger')}${statCard('Aproveitamento', rate(s.won, s.lost), 'star', 'warning')}`);
      $('#sizes', body).innerHTML = String(html`${Object.keys(SIZES).map((k) => { const b = s.bySize[k] || { total: 0, won: 0, lost: 0 }; return html`<div class="card"><div class="card-body"><div class="subtle small">Ações ${sizeLabel(k, cfg).toLowerCase()}s</div><div style="font-size:22px;font-weight:700">${fmtNumber(b.total)}</div><div class="small">${b.won} vitória(s) • ${b.lost} derrota(s) • ${rate(b.won, b.lost)}</div></div></div>`; })}`);
      const table = $('#table', body);
      if (!st.ranking.length) { table.innerHTML = String(emptyState('Nenhuma ação encerrada neste período.', 'zap')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Ações</th><th>Vitórias</th><th>Derrotas</th><th>Aproveitamento</th></tr></thead><tbody>
        ${st.ranking.map((u, i) => html`<tr><td>${i + 1}</td><td><strong>${u.user_tag || u.user_id}</strong><div class="subtle small">${u.user_id}</div></td>
          <td><strong>${u.played}</strong></td><td>${u.won}</td><td>${u.lost}</td><td>${rate(u.won, u.lost)}</td></tr>`)}</tbody></table></div>`);
    };
    $('#range', body).addEventListener('change', (e) => { range = e.target.value; load(); });
    ctx.on('actions:updated', () => load());
    await load();
  }

  // ───────────── Histórico ─────────────
  async function historyView() {
    const cfg = await ctx.settings('actions');
    const f = { status: '', size: '', search: '' };
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="status" style="width:auto"><option value="">Todas</option>${Object.entries(STATUS).map(([k, [, l]]) => html`<option value="${k}">${l}</option>`)}</select>
        <select class="select" id="size" style="width:auto"><option value="">Todos os tamanhos</option>${Object.keys(SIZES).map((k) => html`<option value="${k}">${sizeLabel(k, cfg)}</option>`)}</select>
        <input class="input" id="search" placeholder="Buscar ação ou membro" style="width:260px"></div></div><div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/actions/list${qs({ page, ...f })}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhuma ação encontrada.', 'zap')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Ação</th><th>Tamanho</th><th>Participantes</th><th>Resultado</th><th>Registrada</th><th></th></tr></thead><tbody>
        ${data.rows.map((a) => html`<tr><td>${a.id}</td><td><strong>${a.name}</strong><div class="subtle small">por ${a.creator_tag || a.creator_id}</div></td>
          <td>${sizeLabel(a.size, cfg)}</td><td>${a.participant_count}</td><td>${badge(a.status)}</td>
          <td title="${fmtDate(a.created_at)}">${fmtRelative(a.created_at)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${a.id}">${ic('eye')} Ver</button></td></tr>`)}</tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = (e) => { const b = e.target.closest('[data-view]'); if (b) open(Number(b.dataset.view), () => load(data.page)); };
    };
    async function open(id, reload) {
      const a = await ctx.api.get(`${ctx.base}/actions/${id}`);
      const finish = (status, label) => ({
        label, class: status === 'won' ? 'btn-primary' : status === 'lost' ? 'btn-danger' : '',
        onClick: async ({ button, close }) => { if (await withLoading(button, () => ctx.api.post(`${ctx.base}/actions/${id}/finish`, { status }), { success: 'Ação encerrada' })) { close(); reload(); } },
      });
      modal({
        title: `Ação #${a.id}: ${a.name}`,
        body: html`<div class="kv"><div><span>Tamanho</span>${sizeLabel(a.size, cfg)}</div><div><span>Resultado</span>${badge(a.status)}</div>
          <div><span>Registrada</span>${fmtDate(a.created_at)} por ${a.creator_tag || a.creator_id}</div>${a.ended_at ? html`<div><span>Encerrada</span>${fmtDate(a.ended_at)}</div>` : ''}</div>
          <h4 style="margin:16px 0 8px">Participantes (${a.participants.length})</h4>
          ${a.participants.length ? html`<ul style="margin:0 0 0 18px">${a.participants.map((p) => html`<li>${p.user_tag || p.user_id} <span class="subtle small">${p.user_id}</span></li>`)}</ul>` : html`<p class="muted">Ninguém.</p>`}
          ${a.message_id ? html`<p class="small" style="margin-top:12px"><a href="https://discord.com/channels/${ctx.guildId}/${a.channel_id}/${a.message_id}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}`,
        actions: a.status === 'open' ? [{ label: 'Fechar' }, finish('cancelled', 'Cancelar ação'), finish('lost', 'Derrota'), finish('won', 'Vitória')] : [{ label: 'Fechar' }],
      });
    }
    $('#status', body).addEventListener('change', (e) => { f.status = e.target.value; load(); });
    $('#size', body).addEventListener('change', (e) => { f.size = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { f.search = e.target.value.trim(); load(); }));
    ctx.on('actions:updated', () => load());
    await load();
  }

  // ───────────── Configurar ─────────────
  async function setupView() {
    const [s, st] = await Promise.all([ctx.settings('actions'), ctx.api.get(`${ctx.base}/actions/status`)]);
    body.innerHTML = String(html`${st.problems.length ? html`<div class="callout warning" style="margin-bottom:16px">${st.problems.join(' ')}</div>` : ''}
      <div class="card"><div class="card-head"><div><h3>Tamanhos das ações</h3><p class="muted small">Limite de pessoas (0 = sem limite) e a lista de ações de cada tamanho, uma por linha. Sem lista, quem registra escreve o nome.</p></div></div>
        <div class="card-body"><div class="grid grid-3">${Object.keys(SIZES).map((k) => html`<div data-size="${k}">
          <div class="field"><label>Nome</label><input class="input" data-k="label" maxlength="30" value="${s.sizes[k].label}"></div>
          <div class="field"><label>Máximo de pessoas</label><input class="input" data-k="max" type="number" min="0" max="100" value="${s.sizes[k].max}"></div>
          <div class="field"><label>Ações (uma por linha)</label><textarea class="textarea" data-k="names" rows="6" placeholder="Ex.: Lojinha&#10;Caixa eletrônico">${s.sizes[k].names.join('\n')}</textarea></div></div>`)}</div></div></div>
      <div class="card"><div class="card-head"><div><h3>Quem pode</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Quem pode registrar ação</label><div id="creatorRoles"></div><span class="help">Vazio = qualquer um.</span></div>
        <div class="field"><label>Quem pode encerrar qualquer ação</label><div id="managerRoles"></div><span class="help">Quem registrou a ação sempre pode marcar vitória ou derrota.</span></div>
        <div class="field"><label>Canal onde as ações aparecem</label><div id="actionsChannel"></div><span class="help">Vazio = no mesmo canal do botão.</span></div>
        <div class="field"><label>Canal de resultados</label><div id="logChannel"></div><span class="help">Recebe cada ação encerrada.</span></div>
        <div class="field"><label>Cargo marcado quando sai ação</label><div id="mentionRole"></div></div>
      </div></div></div>
      <div class="card"><div class="card-head"><div><h3>Mensagem de registrar ação</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar mensagem' : 'Publicar mensagem'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Canal</label><div id="panelChannel"></div></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Emoji do botão</label><input class="input" id="buttonEmoji" maxlength="64" value="${s.buttonEmoji}"></div>
      </div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = {
      creatorRoles: mount(body, '#creatorRoles', await rolePicker(ctx, s.creatorRoles)),
      managerRoles: mount(body, '#managerRoles', await rolePicker(ctx, s.managerRoles)),
      actionsChannel: mount(body, '#actionsChannel', await channelPicker(ctx, s.actionsChannel)),
      logChannel: mount(body, '#logChannel', await channelPicker(ctx, s.logChannel)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
      mentionRole: mount(body, '#mentionRole', await rolePicker(ctx, s.mentionRole, { multiple: false, placeholder: 'Ninguém' })),
    };
    const editor = await editorFor(ctx, s.panel, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn primary">${$('#buttonEmoji', body)?.value || ''} ${$('#buttonLabel', body)?.value || 'Registrar ação'}</span></div>`,
    });
    $('#editor', body).appendChild(editor.el);
    $$('#buttonLabel, #buttonEmoji', body).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || (Array.isArray(s[k]) ? [] : null)])),
      sizes: Object.fromEntries($$('[data-size]', body).map((el) => [el.dataset.size, {
        label: $('[data-k=label]', el).value.trim() || SIZES[el.dataset.size],
        max: Math.max(0, Number($('[data-k=max]', el).value) || 0),
        names: [...new Set($('[data-k=names]', el).value.split('\n').map((n) => n.trim()).filter(Boolean))].slice(0, 25),
      }])),
      panel: editor.getValue(), buttonLabel: $('#buttonLabel', body).value.trim() || 'Registrar ação', buttonEmoji: $('#buttonEmoji', body).value.trim(),
    });
    $('#save', body).addEventListener('click', async (e) => {
      if (await withLoading(e.currentTarget, () => ctx.saveSettings('actions', collect()), { success: 'Ações salvas' })) setupView();
    });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da mensagem.');
      if (!(await withLoading(btn, () => ctx.saveSettings('actions', collect())))) return;
      if (ctx.guild.features?.actions !== true && await confirmDialog({ title: 'Ligar o contador de ações?', message: 'Está desligado. Quer ligar agora? Desligado, o botão não funciona.', confirmLabel: 'Ligar' })) {
        await ctx.saveSettings('modules', { actions: true }); await ctx.refreshGuild(); drawSwitch();
      }
      const r = await withLoading(btn, () => ctx.api.post(`${ctx.base}/actions/publish`), { success: 'Mensagem publicada no Discord' });
      if (r) setupView();
    });
  }

  const views = { stats: statsView, history: historyView, setup: setupView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'stats', label: 'Placar e ranking' }, { id: 'history', label: 'Histórico' }, { id: 'setup', label: 'Configurar e publicar' }], 'stats', show));
  await show('stats');
}
