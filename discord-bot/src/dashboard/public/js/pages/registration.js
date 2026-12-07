import { html, ic, $, $$, notify, withLoading, modal, promptDialog, fmtDate, fmtRelative, fmtNumber, pager, emptyState, statusBadge, debounce, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, moduleDisabledNotice } from '../components/common.js';
import { createQuestionsEditor } from '../components/questions.js';
import { qs } from '../api.js';

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${fmtNumber(value)}</div></div>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Registro', 'Formulário de entrada com perguntas personalizadas, aprovação da equipe e cargos automáticos.')}
    ${moduleDisabledNotice(ctx, 'registration', 'Registro')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function listView() {
    let status = 'pending';
    let search = '';
    body.innerHTML = String(html`<div class="grid grid-4" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="status" style="width:auto"><option value="pending">Pendentes</option><option value="approved">Aprovados</option><option value="rejected">Reprovados</option><option value="">Todos</option></select>
        <input class="input" id="search" placeholder="Buscar por usuário ou ID" style="width:260px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);

    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/registrations${qs({ page, status, search })}`);
      const c = data.counts || {};
      $('#counts', body).innerHTML = String(html`${statCard('Total', c.total, 'clipboard')}${statCard('Pendentes', c.pending, 'clock', 'warning')}${statCard('Aprovados', c.approved, 'check', 'success')}${statCard('Reprovados', c.rejected, 'x', 'danger')}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhum registro encontrado.', 'clipboard')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Usuário</th><th>Status</th><th>Aprovações</th><th>Enviado</th><th>Analisado por</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td>${r.id}</td><td><strong>${r.user_tag || r.user_id}</strong><div class="subtle small">${r.user_id}</div></td><td>${statusBadge(r.status)}</td>
          <td>${r.approvals.length}</td><td title="${fmtDate(r.created_at)}">${fmtRelative(r.created_at)}</td>
          <td>${r.reviewer_tag || '—'}${r.reviewed_at ? html`<div class="subtle small">${fmtDate(r.reviewed_at)}</div>` : ''}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${r.id}">${ic('eye')} Ver</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = (e) => {
        const b = e.target.closest('[data-view]');
        if (b) openRegistration(data.rows.find((r) => r.id === Number(b.dataset.view)), () => load(data.page));
      };
    };
    $('#status', body).addEventListener('change', (e) => { status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('registration:new', () => load());
    ctx.on('registration:updated', () => load());
    await load();
  }

  function openRegistration(reg, reload) {
    const pending = reg.status === 'pending';
    const decide = async (status, button, close) => {
      let reason = null;
      if (status === 'rejected') {
        reason = await promptDialog({ title: 'Reprovar registro', label: 'Motivo (enviado ao usuário, se a DM estiver ativa)', danger: true, confirmLabel: 'Reprovar' });
        if (reason === null) return;
      }
      const res = await withLoading(button, () => ctx.api.post(`${ctx.base}/registrations/${reg.id}/decision`, { status, reason: reason || undefined }), { success: status === 'approved' ? 'Registro aprovado' : 'Registro reprovado' });
      if (res) { close(); reload(); }
    };
    modal({
      title: `Registro #${reg.id} — ${reg.user_tag || reg.user_id}`,
      size: 'lg',
      body: html`<div class="kv" style="margin-bottom:16px"><div><span>Status</span>${statusBadge(reg.status)}</div><div><span>Enviado em</span>${fmtDate(reg.created_at)}</div>
          ${reg.reviewer_tag ? html`<div><span>Analisado por</span>${reg.reviewer_tag} — ${fmtDate(reg.reviewed_at)}</div>` : ''}
          ${reg.reason ? html`<div><span>Motivo</span>${reg.reason}</div>` : ''}
          <div><span>Aprovações da equipe</span>${reg.approvals.length ? reg.approvals.join(', ') : 'nenhuma'}</div></div>
        <div class="answers">${reg.answers.map((a) => html`<div class="answer"><div class="subtle small">${a.question}</div><div style="white-space:pre-wrap">${a.answer}</div></div>`)}</div>`,
      actions: pending ? [
        { label: 'Fechar' },
        { label: 'Reprovar', class: 'btn-danger', onClick: ({ button, close }) => decide('rejected', button, close) },
        { label: 'Aprovar', class: 'btn-success', onClick: ({ button, close }) => decide('approved', button, close) },
      ] : [{ label: 'Fechar' }],
    });
  }

  async function questionsView() {
    const list = await ctx.api.get(`${ctx.base}/registration/questions`);
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Perguntas do formulário</h3><p>Até 10 perguntas. O Discord exibe no máximo 5 por janela; acima disso o formulário é dividido em etapas automaticamente.</p></div></div>
      <div class="card-body" id="q"></div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar perguntas</button></div></div>`);
    const editor = createQuestionsEditor(list, { max: 10 });
    $('#q', body).appendChild(editor.el);
    $('#save', body).addEventListener('click', (e) => {
      const questions = editor.getValue();
      if (questions.some((q) => !q.label.trim())) return notify.warning('Preencha o texto de todas as perguntas');
      return withLoading(e.currentTarget, () => ctx.api.put(`${ctx.base}/registration/questions`, { questions }), { success: 'Perguntas salvas' });
    });
  }

  async function settingsView() {
    const s = await ctx.settings('registration');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Painel de registro</h3><p>Mensagem com o botão que inicia o formulário.</p></div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${s.panelMessageId ? 'Atualizar painel' : 'Publicar painel'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Canal do painel</label><div id="panelChannel"></div></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Emoji do botão</label><input class="input" id="buttonEmoji" maxlength="64" value="${s.buttonEmoji}" placeholder="📝 ou <:nome:id>"></div>
      </div><div id="editor"></div></div></div>
      <div class="card"><div class="card-head"><div><h3>Análise e cargos</h3><p>Defina quem aprova e quais cargos são dados ou removidos.</p></div></div><div class="card-body">
        <div class="form-grid">
          <div class="field"><label>Canal de análise (equipe)</label><div id="reviewChannel"></div><span class="help">Cada registro é enviado aqui com botões Aprovar/Reprovar.</span></div>
          <div class="field"><label>Aprovações necessárias</label><input class="input" type="number" id="requiredApprovals" min="1" max="10" value="${s.requiredApprovals}"><span class="help">Quantos membros da equipe precisam aprovar.</span></div>
          <div class="field full"><label>Cargos que podem analisar</label><div id="reviewerRoles"></div><span class="help">Administradores sempre podem analisar.</span></div>
          <div class="field"><label>Cargos ao aprovar</label><div id="approvedRoles"></div></div>
          <div class="field"><label>Cargos removidos ao aprovar</label><div id="removeRolesOnApprove"></div></div>
          <div class="field"><label>Cargo de visitante (ao entrar)</label><div id="visitorRoles"></div><span class="help">Dado ao entrar no servidor e removido após a aprovação.</span></div>
          <div class="field"><label>Ação ao reprovar</label><select class="select" id="rejectAction"><option value="none" ${s.rejectAction === 'none' ? 'selected' : ''}>Nenhuma</option><option value="kick" ${s.rejectAction === 'kick' ? 'selected' : ''}>Expulsar do servidor</option></select></div>
          <div class="field"><label>Formato do apelido ao aprovar</label><input class="input" id="nicknameFormat" maxlength="64" value="${s.nicknameFormat}" placeholder="Ex: {q1} | {user.name}"><span class="help">Use {q1}…{q10} (respostas) e {user.name}. Vazio = não alterar.</span></div>
          <div class="field"><label>Espera para novo envio (minutos)</label><input class="input" type="number" id="reapplyCooldownMinutes" min="0" value="${s.reapplyCooldownMinutes}"></div>
        </div><div class="divider"></div>
        ${toggleRow('requireApproval', s.requireApproval, 'Exigir aprovação da equipe', 'Se desativado, o registro é aprovado automaticamente ao ser enviado.')}
        ${toggleRow('dmResult', s.dmResult, 'Avisar o usuário por DM', 'Envia o resultado (aprovado/reprovado e motivo).')}
        ${toggleRow('allowReapply', s.allowReapply, 'Permitir novo envio após reprovação')}
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar configurações</button></div></div>`);
    const pick = {
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
      reviewChannel: mount(body, '#reviewChannel', await channelPicker(ctx, s.reviewChannel)),
      reviewerRoles: mount(body, '#reviewerRoles', await rolePicker(ctx, s.reviewerRoles)),
      approvedRoles: mount(body, '#approvedRoles', await rolePicker(ctx, s.approvedRoles, { manageableOnly: true })),
      removeRolesOnApprove: mount(body, '#removeRolesOnApprove', await rolePicker(ctx, s.removeRolesOnApprove, { manageableOnly: true })),
      visitorRoles: mount(body, '#visitorRoles', await rolePicker(ctx, s.visitorRoles, { manageableOnly: true })),
    };
    const editor = await editorFor(ctx, s.panel, { showButtons: false, extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn primary">${$('#buttonEmoji', body)?.value || ''} ${$('#buttonLabel', body)?.value || 'Iniciar registro'}</span></div>` });
    $('#editor', body).appendChild(editor.el);
    $$('#buttonLabel, #buttonEmoji', body).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));

    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue()])),
      panel: editor.getValue(),
      buttonLabel: $('#buttonLabel', body).value.trim() || 'Iniciar registro',
      buttonEmoji: $('#buttonEmoji', body).value.trim(),
      requiredApprovals: Number($('#requiredApprovals', body).value) || 1,
      rejectAction: $('#rejectAction', body).value,
      nicknameFormat: $('#nicknameFormat', body).value.trim(),
      reapplyCooldownMinutes: Number($('#reapplyCooldownMinutes', body).value) || 0,
      ...Object.fromEntries($$('.toggle-row input', body).map((i) => [i.name, i.checked])),
    });
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('registration', collect()), { success: 'Configurações de registro salvas' }));
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Selecione o canal do painel');
      const saved = await withLoading(btn, () => ctx.saveSettings('registration', collect()));
      if (!saved) return;
      const res = await withLoading(btn, () => ctx.api.post(`${ctx.base}/registration/publish`), { success: 'Painel publicado no Discord' });
      if (res) btn.lastChild.textContent = ' Atualizar painel';
    });
  }

  const views = { list: listView, questions: questionsView, settings: settingsView };
  const show = (id) => { body.onclick = null; return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'list', label: 'Registros' }, { id: 'questions', label: 'Perguntas' }, { id: 'settings', label: 'Painel e configurações' }], 'list', show));
  await show('list');
}
