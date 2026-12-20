import { html, ic, $, $$, notify, withLoading, modal, confirmDialog, promptDialog, fmtDate, fmtRelative, fmtNumber, pager, emptyState, statusBadge, debounce, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, moduleDisabledNotice } from '../components/common.js';
import { createQuestionsEditor } from '../components/questions.js';
import { qs } from '../api.js';

const STYLE_CLASS = { Primary: 'primary', Secondary: '', Success: 'success', Danger: 'danger' };
const STYLE_LABEL = { Primary: 'Azul', Secondary: 'Cinza', Success: 'Verde', Danger: 'Vermelho' };
const MODES = {
  notify: ['Só avisar a equipe', 'As respostas chegam no canal da equipe, sem botões de aprovação.'],
  approval: ['Com aprovação', 'As respostas chegam com os botões Aprovar e Reprovar; ao aprovar, o bot pode dar cargos.'],
};

const DEFAULT_RETURN_MESSAGE = 'Bem-vindo(a) de volta, {user.name}! Sua ausência em **{server}** terminou hoje e o cargo de ausente foi removido.';
const NO_ABSENCE = { enabled: false, role_id: null, start_question: 0, end_question: 1, return_message: '' };
const ABSENCE_TEMPLATE = {
  name: 'Ausência',
  mode: 'notify',
  questions: [
    { label: 'Data de início', placeholder: 'DD/MM/AAAA ou "hoje"', style: 'short', required: true, min_length: 0, max_length: 20 },
    { label: 'Data de retorno', placeholder: 'DD/MM/AAAA', style: 'short', required: true, min_length: 0, max_length: 20 },
    { label: 'Motivo', placeholder: 'Opcional', style: 'paragraph', required: false, min_length: 0, max_length: 300 },
  ],
  button: { label: 'Registrar ausência', emoji: '🏖️', style: 'Secondary' },
  message: { content: '', embeds: [{ title: '🌙 Vai ficar ausente?', description: 'Avise a equipe antes de sumir.\n\n> 📅 Clique no botão e informe a ida e a volta\n> 🏷️ No dia da ida você recebe o cargo de ausente\n> 🔁 No dia da volta ele sai sozinho', color: '#22c55e', fields: [] }], buttons: [] },
  reviewer_roles: [], approved_roles: [], removed_roles: [], mention_reviewers: false, dm_result: true, cooldown_minutes: 0, enabled: true,
  absence: { enabled: true, role_id: null, start_question: 0, end_question: 1, return_message: DEFAULT_RETURN_MESSAGE },
};

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${fmtNumber(value)}</div></div>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Formulários', 'Mensagens com botão que abre um formulário. As respostas chegam para a equipe, com ou sem aprovação.')}
    ${moduleDisabledNotice(ctx, 'forms', 'Formulários')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  // ───────────── Responses ─────────────
  async function responsesView() {
    const formList = await ctx.api.get(`${ctx.base}/forms?kind=form`);
    let form = '';
    let status = '';
    let search = '';
    body.innerHTML = String(html`<div class="grid grid-4" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="form" style="width:auto"><option value="">Todos os formulários</option>${formList.map((f) => html`<option value="${f.id}">${f.name}</option>`)}</select>
        <select class="select" id="status" style="width:auto"><option value="">Todos os status</option><option value="pending">Aguardando aprovação</option><option value="received">Recebidos (só aviso)</option><option value="approved">Aprovados</option><option value="rejected">Reprovados</option></select>
        <input class="input" id="search" placeholder="Buscar por usuário, ID ou resposta" style="width:260px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);

    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/form-responses${qs({ page, form, status, search, kind: 'form' })}`);
      const c = data.counts || {};
      $('#counts', body).innerHTML = String(html`${statCard('Total', c.total, 'file')}${statCard('Aguardando', c.pending, 'clock', 'warning')}${statCard('Aprovados', c.approved, 'check', 'success')}${statCard('Reprovados', c.rejected, 'x', 'danger')}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState(formList.length ? 'Nenhuma resposta encontrada.' : 'Crie um formulário na aba "Formulários".', 'file')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Formulário</th><th>Usuário</th><th>Status</th><th>Enviado</th><th>Analisado por</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td>${r.id}</td><td>${r.form_name}</td><td><strong>${r.user_tag || r.user_id}</strong><div class="subtle small">${r.user_id}</div></td><td>${statusBadge(r.status)}</td>
          <td title="${fmtDate(r.created_at)}">${fmtRelative(r.created_at)}</td>
          <td>${r.reviewer_tag || '—'}${r.reviewed_at ? html`<div class="subtle small">${fmtDate(r.reviewed_at)}</div>` : ''}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${r.id}">${ic('eye')} Ver</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = (e) => {
        const b = e.target.closest('[data-view]');
        if (b) openResponse(data.rows.find((r) => r.id === Number(b.dataset.view)), () => load(data.page));
      };
    };
    $('#form', body).addEventListener('change', (e) => { form = e.target.value; load(); });
    $('#status', body).addEventListener('change', (e) => { status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('form:new', () => load());
    ctx.on('form:updated', () => load());
    await load();
  }

  function openResponse(r, reload) {
    const pending = r.status === 'pending';
    const decide = async (status, button, close) => {
      let reason = null;
      if (status === 'rejected') {
        reason = await promptDialog({ title: 'Reprovar resposta', label: 'Motivo (enviado ao usuário, se o aviso por DM estiver ativo)', danger: true, confirmLabel: 'Reprovar' });
        if (reason === null) return;
      }
      const res = await withLoading(button, () => ctx.api.post(`${ctx.base}/form-responses/${r.id}/decision`, { status, reason: reason || undefined }), { success: status === 'approved' ? 'Resposta aprovada' : 'Resposta reprovada' });
      if (res) {
        if (res.warnings?.length) notify.warning('Aprovado com avisos', res.warnings.join(' • '));
        close();
        reload();
      }
    };
    modal({
      title: `${r.form_name} — resposta #${r.id}`,
      size: 'lg',
      body: html`<div class="kv" style="margin-bottom:16px"><div><span>Usuário</span>${r.user_tag || '—'} (${r.user_id})</div><div><span>Status</span>${statusBadge(r.status)}</div><div><span>Enviado em</span>${fmtDate(r.created_at)}</div>
          ${r.reviewer_tag ? html`<div><span>Analisado por</span>${r.reviewer_tag} — ${fmtDate(r.reviewed_at)}</div>` : ''}
          ${r.reason ? html`<div><span>Motivo</span>${r.reason}</div>` : ''}</div>
        <div class="answers">${r.answers.map((a) => html`<div class="answer"><div class="subtle small">${a.question}</div><div style="white-space:pre-wrap">${a.answer}</div></div>`)}</div>`,
      actions: pending ? [
        { label: 'Fechar' },
        { label: 'Reprovar', class: 'btn-danger', onClick: ({ button, close }) => decide('rejected', button, close) },
        { label: 'Aprovar', class: 'btn-success', onClick: ({ button, close }) => decide('approved', button, close) },
      ] : [{ label: 'Fechar' }],
    });
  }

  // ───────────── Forms ─────────────
  async function formsView() {
    const [list, channels] = await Promise.all([ctx.api.get(`${ctx.base}/forms?kind=form`), ctx.channels()]);
    const channelName = (id) => (id ? `#${channels.find((c) => c.id === id)?.name || 'canal removido'}` : 'sem canal');
    body.innerHTML = String(html`<div class="toolbar"><button class="btn btn-primary" id="new">${ic('plus')} Novo formulário</button><button class="btn btn-ghost" id="absenceTpl">${ic('calendar')} Modelo de ausência</button></div>
      ${list.length ? html`<div class="grid grid-2">${list.map((f) => html`<div class="card"><div class="card-head"><div><h3>${f.name}</h3>
          <p>${MODES[f.mode][0]} · mensagem em ${channelName(f.channel_id)} · respostas em ${channelName(f.review_channel_id)}</p></div>
          ${!f.enabled ? html`<span class="badge">Fechado</span>` : f.message_id ? html`<span class="badge success">Publicado</span>` : html`<span class="badge warning">Não publicado</span>`}</div>
        <div class="card-body"><div class="kv"><div><span>Perguntas</span>${f.questions.length}</div>${f.absence?.enabled ? html`<div><span>Ausência</span>cargo automático ativado</div>` : ''}<div><span>Respostas</span>${fmtNumber(f.response_count)}</div>${f.mode === 'approval' ? html`<div><span>Aguardando aprovação</span>${f.pending_count ? html`<strong>${fmtNumber(f.pending_count)}</strong>` : '0'}</div>` : ''}</div></div>
        <div class="modal-foot"><button class="btn btn-danger btn-sm" data-del="${f.id}" title="Excluir">${ic('trash')}</button><button class="btn btn-ghost btn-sm" data-edit="${f.id}">${ic('edit')} Editar</button>
          <button class="btn btn-primary btn-sm" data-publish="${f.id}">${ic('send')} ${f.message_id ? 'Atualizar no Discord' : 'Publicar'}</button></div></div>`)}</div>`
        : html`<div class="card">${emptyState('Nenhum formulário criado. Clique em "Novo formulário" para começar.', 'file')}</div>`}`);
    $('#new', body).addEventListener('click', () => formModal());
    $('#absenceTpl', body).addEventListener('click', () => formModal(null, ABSENCE_TEMPLATE));
    body.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const f = list.find((x) => x.id === Number(b.dataset.edit || b.dataset.del || b.dataset.publish));
      if (!f) return;
      if (b.dataset.edit) formModal(f);
      if (b.dataset.publish) {
        if (await withLoading(b, () => ctx.api.post(`${ctx.base}/forms/${f.id}/publish`), { success: 'Formulário publicado no Discord' })) formsView();
      }
      if (b.dataset.del && await confirmDialog({ title: 'Excluir formulário', message: `Excluir "${f.name}"? A mensagem publicada no Discord será apagada. As respostas já recebidas continuam na aba Respostas.`, confirmLabel: 'Excluir', danger: true })) {
        await withLoading(b, () => ctx.api.del(`${ctx.base}/forms/${f.id}`), { success: 'Formulário excluído' });
        formsView();
      }
    };
  }

  async function formModal(form, preset = null) {
    const f = form || structuredClone(preset) || {
      name: '', mode: 'notify', questions: [{ label: 'Qual é o seu nome?', style: 'short', required: true }],
      button: { label: 'Preencher formulário', emoji: '📝', style: 'Primary' },
      message: { content: '', embeds: [{ title: '📝 Formulário', description: 'Clique no botão abaixo para preencher o formulário.\n\n-# Responda com atenção.', color: '#22c55e', fields: [] }], buttons: [] },
      reviewer_roles: [], approved_roles: [], removed_roles: [], mention_reviewers: true, dm_result: true, cooldown_minutes: 0, enabled: true,
    };
    f.absence = { ...NO_ABSENCE, ...(f.absence || {}) };
    let m = null;
    const val = (id) => (m ? $(`#${id}`, m.root)?.value : undefined);
    const editor = await editorFor(ctx, f.message, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn ${STYLE_CLASS[val('btnStyle') || f.button.style || 'Primary']}">${val('btnEmoji') ?? f.button.emoji ?? ''} ${val('btnLabel') || f.button.label || 'Preencher formulário'}</span></div>`,
    });
    const questions = createQuestionsEditor(f.questions, { max: 5 });

    m = modal({
      title: form ? `Editar formulário: ${form.name}` : 'Novo formulário',
      size: 'xl',
      body: html`<div class="form-grid" style="margin-bottom:18px">
          <div class="field"><label>Nome do formulário</label><input class="input" id="name" maxlength="60" value="${f.name}" placeholder="Ex: Candidatura para staff"><span class="help">Aparece para a equipe e no topo da janela do formulário.</span></div>
          <div class="field"><label>Tipo</label><select class="select" id="mode">${Object.entries(MODES).map(([k, [l]]) => html`<option value="${k}" ${f.mode === k ? 'selected' : ''}>${l}</option>`)}</select><span class="help" id="modeHelp">${MODES[f.mode][1]}</span></div>
          <div class="field"><label>Canal da mensagem (onde os membros clicam)</label><div id="channel"></div></div>
          <div class="field"><label>Canal da equipe (onde as respostas chegam)</label><div id="reviewChannel"></div></div>
          <div class="field full"><label>Cargos da equipe</label><div id="reviewerRoles"></div><span class="help">Mencionados quando chega uma resposta e, no modo com aprovação, podem aprovar ou reprovar. Quem tem a permissão "Gerenciar servidor" sempre pode.</span></div>
        </div>
        <div class="card" style="margin-bottom:18px" id="approvalCard"><div class="card-head"><div><h3>Ao aprovar</h3><p>Opcional. O cargo do bot precisa estar acima destes cargos.</p></div></div><div class="card-body"><div class="form-grid">
          <div class="field"><label>Dar estes cargos</label><div id="approvedRoles"></div></div>
          <div class="field"><label>Remover estes cargos</label><div id="removedRoles"></div></div>
        </div></div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Ausência</h3><p>Use para pedidos de ausência: o bot dá um cargo no dia do início e tira no dia do retorno, avisando o membro por DM.</p></div></div><div class="card-body">
          ${toggleRow('absence_enabled', f.absence.enabled, 'Este formulário registra ausências', 'As datas são lidas das perguntas escolhidas abaixo (formato DD/MM/AAAA, ou "hoje"). No modo com aprovação, a ausência só vale depois de aprovada.')}
          <div id="absenceFields" style="margin-top:12px"><div class="form-grid">
            <div class="field"><label>Cargo de ausente</label><div id="absenceRole"></div></div>
            <div class="field"><label>Pergunta da data de início</label><select class="select" id="startQ"></select></div>
            <div class="field"><label>Pergunta da data de retorno</label><select class="select" id="endQ"></select></div>
            <div class="field full"><label>Mensagem no privado no dia do retorno</label><textarea class="textarea" id="returnMessage" rows="3" maxlength="1500" placeholder="${DEFAULT_RETURN_MESSAGE}">${f.absence.return_message || ''}</textarea>
              <span class="help">Variáveis: {user}, {user.name}, {server}, {inicio}, {retorno}. Vazio = mensagem padrão. O cargo é removido à meia-noite do dia do retorno (fuso do servidor).</span></div>
          </div></div>
        </div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Perguntas</h3><p>Até 5 perguntas (limite do Discord para uma janela de formulário).</p></div></div><div class="card-body" id="questions"></div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Opções</h3></div></div><div class="card-body">
          <div class="form-grid" style="margin-bottom:12px">
            <div class="field"><label>Esperar antes de responder de novo (minutos)</label><input class="input" type="number" id="cooldown" min="0" max="525600" value="${f.cooldown_minutes}"><span class="help">0 = sem espera. No modo com aprovação, ninguém envia outra resposta enquanto a anterior aguarda análise.</span></div>
            <div class="field"><label>Título da janela do formulário</label><input class="input" id="modalTitle" maxlength="45" value="${f.modal_title || ''}" placeholder="Igual ao nome do formulário"></div>
          </div>
          ${toggleRow('enabled', f.enabled, 'Aceitando respostas', 'Desative para fechar o formulário sem apagar a mensagem.')}
          ${toggleRow('mention_reviewers', f.mention_reviewers, 'Mencionar os cargos da equipe', 'Cada nova resposta notifica os cargos acima.')}
          <div id="dmRow">${toggleRow('dm_result', f.dm_result, 'Avisar o membro por DM', 'Envia o resultado (aprovado ou reprovado, com o motivo).')}</div>
        </div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Botão</h3></div></div><div class="card-body"><div class="form-grid">
          <div class="field"><label>Texto</label><input class="input" id="btnLabel" maxlength="80" value="${f.button.label}"></div>
          <div class="field"><label>Emoji</label><input class="input" id="btnEmoji" maxlength="64" value="${f.button.emoji || ''}" placeholder="📝 ou <:nome:id>"></div>
          <div class="field"><label>Cor</label><select class="select" id="btnStyle">${Object.entries(STYLE_LABEL).map(([k, l]) => html`<option value="${k}" ${(f.button.style || 'Primary') === k ? 'selected' : ''}>${l}</option>`)}</select></div>
        </div></div></div>
        <div id="editor"></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Salvar formulário', class: 'btn-primary',
        onClick: async ({ button, close }) => {
          const qList = questions.getValue();
          const { absence_enabled: absenceEnabled, ...toggles } = Object.fromEntries($$('.toggle-row input', m.root).map((i) => [i.name, i.checked]));
          const absence = {
            enabled: absenceEnabled,
            role_id: pick.absenceRole.getValue(),
            start_question: Number(val('startQ')),
            end_question: Number(val('endQ')),
            return_message: val('returnMessage').trim(),
          };
          const data = {
            id: form?.id,
            kind: 'form',
            name: val('name').trim(),
            mode: val('mode'),
            channel_id: pick.channel.getValue(),
            review_channel_id: pick.reviewChannel.getValue(),
            reviewer_roles: pick.reviewerRoles.getValue(),
            approved_roles: pick.approvedRoles.getValue(),
            removed_roles: pick.removedRoles.getValue(),
            questions: qList,
            cooldown_minutes: Number(val('cooldown')) || 0,
            modal_title: val('modalTitle').trim(),
            button: { label: val('btnLabel').trim() || 'Preencher formulário', emoji: val('btnEmoji').trim(), style: val('btnStyle') },
            message: editor.getValue(),
            ...toggles,
            absence,
          };
          if (!data.name) return notify.warning('Informe o nome do formulário');
          if (!data.review_channel_id) return notify.warning('Escolha o canal da equipe, onde as respostas vão chegar');
          if (!qList.length) return notify.warning('Adicione pelo menos uma pergunta');
          if (absence.enabled) {
            if (!absence.role_id) return notify.warning('Escolha o cargo de ausente');
            if (absence.start_question === absence.end_question) return notify.warning('Escolha perguntas diferentes para a data de início e a de retorno');
            if (Math.max(absence.start_question, absence.end_question) >= qList.length) return notify.warning('As perguntas de data escolhidas não existem mais');
          }
          if (qList.some((q) => !q.label.trim())) return notify.warning('Preencha o texto de todas as perguntas');
          const saved = await withLoading(button, () => ctx.api.post(`${ctx.base}/forms`, data), { success: 'Formulário salvo. Clique em "Publicar" para enviá-lo ao Discord.' });
          if (saved) { close(); formsView(); }
          return null;
        },
      }],
    });

    const pick = {
      channel: mount(m.root, '#channel', await channelPicker(ctx, f.channel_id)),
      reviewChannel: mount(m.root, '#reviewChannel', await channelPicker(ctx, f.review_channel_id)),
      reviewerRoles: mount(m.root, '#reviewerRoles', await rolePicker(ctx, f.reviewer_roles)),
      approvedRoles: mount(m.root, '#approvedRoles', await rolePicker(ctx, f.approved_roles, { manageableOnly: true })),
      removedRoles: mount(m.root, '#removedRoles', await rolePicker(ctx, f.removed_roles, { manageableOnly: true })),
      absenceRole: mount(m.root, '#absenceRole', await rolePicker(ctx, f.absence.role_id, { multiple: false, manageableOnly: true, placeholder: 'Selecione o cargo' })),
    };
    $('#questions', m.root).appendChild(questions.el);
    $('#editor', m.root).appendChild(editor.el);
    const syncMode = () => {
      const approval = val('mode') === 'approval';
      $('#approvalCard', m.root).classList.toggle('hidden', !approval);
      $('#dmRow', m.root).classList.toggle('hidden', !approval);
      $('#modeHelp', m.root).textContent = MODES[val('mode')][1];
    };
    $('#mode', m.root).addEventListener('change', syncMode);
    syncMode();
    // Question choosers follow the questions being edited.
    const fillQuestionSelects = () => {
      const labels = questions.getValue().map((q, i) => `${i + 1}. ${q.label || '(sem texto)'}`);
      [['startQ', f.absence.start_question], ['endQ', f.absence.end_question]].forEach(([id, initial]) => {
        const sel = $(`#${id}`, m.root);
        const current = sel.options.length ? Number(sel.value) : initial;
        sel.innerHTML = String(html`${labels.map((l, i) => html`<option value="${i}" ${i === current ? 'selected' : ''}>${l}</option>`)}`);
      });
    };
    fillQuestionSelects();
    $('#questions', m.root).addEventListener('input', fillQuestionSelects);
    $('#questions', m.root).addEventListener('click', () => setTimeout(fillQuestionSelects));
    const syncAbsence = () => $('#absenceFields', m.root).classList.toggle('hidden', !$('[name=absence_enabled]', m.root).checked);
    $('[name=absence_enabled]', m.root).addEventListener('change', syncAbsence);
    syncAbsence();
    $$('#btnLabel, #btnEmoji, #btnStyle', m.root).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
  }

  // ───────────── Absences ─────────────
  async function absencesView() {
    const roles = await ctx.roles();
    const roleName = (id) => roles.find((r) => r.id === id)?.name || 'cargo removido';
    let status = 'active';
    body.innerHTML = String(html`<div class="grid grid-3" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="status" style="width:auto"><option value="active">Ausentes agora</option><option value="scheduled">Agendadas</option><option value="ended">Encerradas</option><option value="cancelled">Canceladas</option><option value="">Todas</option></select></div>
        <span class="subtle small">Crie um formulário com "Modelo de ausência" na aba Formulários.</span></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/absences${qs({ page, status })}`);
      const c = data.counts || {};
      const dayFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: data.timezone || undefined, day: '2-digit', month: '2-digit', year: 'numeric' });
      const day = (ms) => dayFmt.format(new Date(ms));
      $('#counts', body).innerHTML = String(html`${statCard('Ausentes agora', c.active, 'clock', 'warning')}${statCard('Agendadas', c.scheduled, 'calendar')}${statCard('Encerradas', c.ended, 'check', 'success')}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhuma ausência aqui.', 'calendar')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Cargo</th><th>Início</th><th>Retorno</th><th>Status</th><th>Motivo</th><th></th></tr></thead><tbody>
        ${data.rows.map((a) => html`<tr><td>${a.id}</td><td><strong>${a.user_tag || a.user_id}</strong><div class="subtle small">${a.form_name || ''}</div></td><td>@${roleName(a.role_id)}</td>
          <td>${day(a.starts_at)}</td><td>${day(a.ends_at)}</td><td>${statusBadge(a.status)}</td><td class="truncate" style="max-width:220px" title="${a.reason || ''}">${a.reason || '—'}</td>
          <td class="actions">${a.status === 'active' ? html`<button class="btn btn-ghost btn-xs" data-end="${a.id}">${ic('check')} Encerrar agora</button>`
            : a.status === 'scheduled' ? html`<button class="btn btn-ghost btn-xs" data-cancel="${a.id}">${ic('x')} Cancelar</button>` : ''}</td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = async (e) => {
        const b = e.target.closest('button[data-end], button[data-cancel]');
        if (!b) return;
        const ending = !!b.dataset.end;
        const ok = await confirmDialog(ending
          ? { title: 'Encerrar ausência', message: 'O cargo de ausente será removido agora e o membro recebe a mensagem de retorno no privado.', confirmLabel: 'Encerrar' }
          : { title: 'Cancelar ausência', message: 'A ausência agendada será cancelada. O membro não recebe o cargo nem mensagem.', confirmLabel: 'Cancelar ausência', danger: true });
        if (!ok) return;
        if (await withLoading(b, () => ctx.api.post(`${ctx.base}/absences/${b.dataset.end || b.dataset.cancel}/end`, { notify: true }), { success: ending ? 'Ausência encerrada' : 'Ausência cancelada' })) load(data.page);
      };
    };
    $('#status', body).addEventListener('change', (e) => { status = e.target.value; load(); });
    ctx.on('form:absence', () => load());
    await load();
  }

  const views = { responses: responsesView, forms: formsView, absences: absencesView };
  const show = (id) => { body.onclick = null; return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'responses', label: 'Respostas' }, { id: 'forms', label: 'Formulários' }, { id: 'absences', label: 'Ausências' }], 'responses', show));
  await show('responses');
}
