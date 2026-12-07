import { html, ic, $, $$, notify, withLoading, confirmDialog, fmtDate, fmtRelative, fmtDuration, pager, emptyState, debounce, toggleRow } from '../ui.js';
import { pageHead, tabs, moduleDisabledNotice, memberSearch } from '../components/common.js';
import { qs } from '../api.js';

const ACTIONS = {
  ban: ['Banir', 'danger'], unban: ['Desbanir', 'success'], kick: ['Expulsar', 'danger'],
  timeout: ['Castigo (timeout)', 'warning'], untimeout: ['Remover castigo', 'success'], warn: ['Advertir', 'warning'],
};
const SOURCES = { command: 'Comando', dashboard: 'Painel', auto: 'Automático', external: 'Discord' };
const actionBadge = (a) => html`<span class="badge ${ACTIONS[a]?.[1] || ''}">${ACTIONS[a]?.[0] || a}</span>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Moderação', 'Aplique punições, consulte casos e advertências e configure punições automáticas.')}
    ${moduleDisabledNotice(ctx, 'moderation', 'Moderação')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  const casesTable = (rows) => html`<div class="table-wrap"><table class="table"><thead><tr><th>Caso</th><th>Ação</th><th>Usuário</th><th>Moderador</th><th>Motivo</th><th>Duração</th><th>Origem</th><th>Data</th></tr></thead><tbody>
    ${rows.map((c) => html`<tr><td>#${c.case_number}</td><td>${actionBadge(c.action)}</td><td><strong>${c.user_tag || c.user_id}</strong><div class="subtle small">${c.user_id}</div></td>
      <td>${c.moderator_tag || '—'}</td><td class="truncate" style="max-width:260px" title="${c.reason || ''}">${c.reason || html`<span class="subtle">sem motivo</span>`}</td>
      <td>${c.duration ? fmtDuration(c.duration) : '—'}</td><td><span class="badge">${SOURCES[c.source] || c.source}</span></td><td class="nowrap" title="${fmtDate(c.created_at)}">${fmtRelative(c.created_at)}</td></tr>`)}
  </tbody></table></div>`;

  async function actionView() {
    body.innerHTML = String(html`<div class="grid grid-2">
      <div class="card"><div class="card-head"><div><h3>Aplicar ação</h3><p>A ação é executada pelo bot e registrada com você como responsável.</p></div></div><div class="card-body">
        <div class="field" style="margin-bottom:14px"><label>Membro ou ID do usuário</label><div id="member"></div><span class="help">Para desbanir, informe o ID do usuário.</span></div>
        <div class="form-grid">
          <div class="field"><label>Ação</label><select class="select" id="action">${Object.entries(ACTIONS).map(([k, [l]]) => html`<option value="${k}">${l}</option>`)}</select></div>
          <div class="field" id="duration-field"><label>Duração</label><input class="input" id="duration" placeholder="Ex: 10m, 2h, 1d"></div>
          <div class="field hidden" id="days-field"><label>Apagar mensagens dos últimos</label><select class="select" id="days">${[0, 1, 2, 3, 4, 5, 6, 7].map((d) => html`<option value="${d}">${d ? `${d} dia(s)` : 'Não apagar'}</option>`)}</select></div>
          <div class="field full"><label>Motivo</label><textarea class="textarea" id="reason" maxlength="500" rows="3"></textarea></div>
        </div></div>
        <div class="modal-foot"><button class="btn btn-danger" id="apply">${ic('hammer')} Aplicar</button></div></div>
      <div class="card"><div class="card-head"><div><h3>Histórico do usuário</h3><p id="hist-sub">Selecione um membro para ver casos e advertências.</p></div></div><div class="card-body" id="history">${emptyState('Nenhum usuário selecionado.', 'users')}</div></div>
    </div>`);
    const history = $('#history', body);
    const loadHistory = async (userId) => {
      if (!userId) return;
      const data = await ctx.api.get(`${ctx.base}/moderation/users/${userId}`);
      $('#hist-sub', body).textContent = `${data.warnings.length} advertência(s) ativa(s) · ${data.cases.length} caso(s)`;
      history.innerHTML = String(data.cases.length ? casesTable(data.cases) : emptyState('Este usuário não possui histórico.', 'shield'));
    };
    const member = memberSearch(ctx, { placeholder: 'Buscar por nome ou colar ID', onSelect: loadHistory });
    $('#member', body).replaceWith(member.el);
    $('input.input', member.el).addEventListener('change', () => loadHistory(member.getValue()));

    const actionSel = $('#action', body);
    const syncFields = () => {
      $('#duration-field', body).classList.toggle('hidden', actionSel.value !== 'timeout');
      $('#days-field', body).classList.toggle('hidden', actionSel.value !== 'ban');
    };
    actionSel.addEventListener('change', syncFields);
    syncFields();

    $('#apply', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const userId = member.getValue();
      if (!userId) return notify.warning('Selecione um membro ou informe um ID válido');
      const action = actionSel.value;
      const duration = $('#duration', body).value.trim();
      if (action === 'timeout' && !duration) return notify.warning('Informe a duração do castigo');
      if (!(await confirmDialog({ title: ACTIONS[action][0], message: `Confirmar ação "${ACTIONS[action][0]}" para o usuário ${userId}?`, confirmLabel: 'Confirmar', danger: true }))) return;
      const res = await withLoading(btn, () => ctx.api.post(`${ctx.base}/moderation/action`, {
        action, user_id: userId, reason: $('#reason', body).value.trim() || undefined,
        duration: action === 'timeout' ? duration : undefined, delete_days: action === 'ban' ? Number($('#days', body).value) : undefined,
      }));
      if (!res) return;
      notify.success(`Caso #${res.case.case_number} registrado`, res.dmSent ? 'O usuário foi notificado por DM.' : '');
      const auto = res.extra?.automatic;
      if (auto?.action) notify.warning('Punição automática aplicada', `Limite de advertências atingido: ${ACTIONS[auto.action]?.[0] || auto.action} (caso #${auto.case}).`);
      $('#reason', body).value = '';
      loadHistory(userId);
    });
  }

  async function casesView() {
    let action = '';
    let search = '';
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="filter" style="width:auto"><option value="">Todas as ações</option>${Object.entries(ACTIONS).map(([k, [l]]) => html`<option value="${k}">${l}</option>`)}</select>
        <input class="input" id="search" placeholder="Buscar por usuário, ID ou motivo" style="width:280px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/moderation/cases${qs({ page, action, search })}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhum caso registrado.', 'shield')); return; }
      table.innerHTML = String(html`${casesTable(data.rows)}<div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
    };
    $('#filter', body).addEventListener('change', (e) => { action = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('moderation:new', () => load());
    await load();
  }

  async function warningsView() {
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/moderation/warnings${qs({ page })}`);
      if (!data.rows.length) { body.innerHTML = String(html`<div class="card">${emptyState('Nenhuma advertência ativa.', 'shield')}</div>`); return; }
      body.innerHTML = String(html`<div class="card"><div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Usuário</th><th>Moderador</th><th>Motivo</th><th>Data</th><th></th></tr></thead><tbody>
        ${data.rows.map((w) => html`<tr><td>${w.id}</td><td class="mono">${w.user_id}</td><td class="mono">${w.moderator_id || '—'}</td><td class="truncate" style="max-width:320px">${w.reason || '—'}</td>
          <td title="${fmtDate(w.created_at)}">${fmtRelative(w.created_at)}</td><td class="actions"><button class="btn btn-danger btn-xs" data-remove="${w.id}">${ic('trash')} Remover</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div></div></div>`);
      $('#pg', body).appendChild(pager(data, load));
      body.onclick = async (e) => {
        const b = e.target.closest('[data-remove]');
        if (!b) return;
        if (!(await confirmDialog({ title: 'Remover advertência', message: `Remover a advertência #${b.dataset.remove}?`, confirmLabel: 'Remover', danger: true }))) return;
        await withLoading(b, () => ctx.api.del(`${ctx.base}/moderation/warnings/${b.dataset.remove}`), { success: 'Advertência removida' });
        load(data.page);
      };
    };
    await load();
  }

  async function settingsView() {
    const s = await ctx.settings('moderation');
    let thresholds = [...s.warnThresholds];
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Configurações de moderação</h3><p>Comportamento das punições aplicadas por comandos e pelo painel.</p></div></div><div class="card-body">
        ${toggleRow('dmOnAction', s.dmOnAction, 'Notificar o usuário por DM', 'Envia ao usuário o motivo, a duração e o responsável pela punição.')}
        ${toggleRow('requireReason', s.requireReason, 'Exigir motivo', 'Comandos sem motivo serão recusados.')}
        <div class="field" style="margin-top:14px"><label>Mensagem de recurso (opcional)</label><textarea class="textarea" id="appeal" maxlength="500" rows="3" placeholder="Ex: Para recorrer, envie um e-mail para…">${s.appealMessage}</textarea><span class="help">Incluída na DM de punição.</span></div>
        <div class="divider"></div>
        <div class="card-head" style="padding:0 0 12px;border:none"><div><h3>Punições automáticas por advertências</h3><p>Ao atingir a quantidade exata de advertências ativas, a ação é aplicada automaticamente.</p></div><button class="btn btn-ghost btn-sm" id="add">${ic('plus')} Adicionar regra</button></div>
        <div id="rules"></div>
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const rulesEl = $('#rules', body);
    const sync = () => {
      thresholds = $$('[data-rule]', rulesEl).map((row) => ({
        count: Number($('[name=count]', row).value) || 1,
        action: $('[name=action]', row).value,
        duration: $('[name=duration]', row).value.trim() || undefined,
      }));
    };
    const renderRules = () => {
      rulesEl.innerHTML = String(thresholds.length ? html`${thresholds.map((r, i) => html`<div class="field-row" data-rule="${i}" style="grid-template-columns:120px 1fr 1fr auto;margin-bottom:8px">
          <input class="input" type="number" name="count" min="1" max="100" value="${r.count}" title="Nº de advertências">
          <select class="select" name="action">${['timeout', 'kick', 'ban'].map((a) => html`<option value="${a}" ${r.action === a ? 'selected' : ''}>${ACTIONS[a][0]}</option>`)}</select>
          <input class="input" name="duration" placeholder="Duração (timeout), ex: 1h" value="${r.duration || ''}">
          <button class="btn btn-danger btn-xs" data-del="${i}">${ic('trash')}</button></div>`)}`
        : emptyState('Nenhuma regra configurada.', 'zap'));
    };
    renderRules();
    $('#add', body).addEventListener('click', () => {
      sync();
      if (thresholds.length >= 10) return notify.warning('Máximo de 10 regras');
      thresholds.push({ count: (thresholds.at(-1)?.count || 0) + 1, action: 'timeout', duration: '1h' });
      return renderRules();
    });
    rulesEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      sync();
      thresholds.splice(Number(b.dataset.del), 1);
      renderRules();
    });
    $('#save', body).addEventListener('click', (e) => {
      sync();
      const counts = thresholds.map((r) => r.count);
      if (new Set(counts).size !== counts.length) return notify.warning('Existem regras com a mesma quantidade de advertências');
      return withLoading(e.currentTarget, () => ctx.saveSettings('moderation', {
        dmOnAction: $('[name=dmOnAction]', body).checked,
        requireReason: $('[name=requireReason]', body).checked,
        appealMessage: $('#appeal', body).value.trim(),
        warnThresholds: thresholds.sort((a, b) => a.count - b.count),
      }), { success: 'Configurações de moderação salvas' });
    });
  }

  const views = { action: actionView, cases: casesView, warnings: warningsView, settings: settingsView };
  const show = (id) => { body.onclick = null; return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'action', label: 'Aplicar ação' }, { id: 'cases', label: 'Casos' }, { id: 'warnings', label: 'Advertências' }, { id: 'settings', label: 'Configurações' }], 'action', show));
  await show('action');
}
