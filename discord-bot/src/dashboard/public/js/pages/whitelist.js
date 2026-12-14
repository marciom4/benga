import { html, ic, $, $$, notify, withLoading, modal, promptDialog, fmtDate, fmtRelative, fmtNumber, pager, emptyState, statusBadge, debounce, toggleRow, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';
import { qs } from '../api.js';

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${fmtNumber(value || 0)}</div></div>`;
const MODES = { review: 'A equipe aprova cada pedido', auto: 'Corrige sozinho pela nota', hybrid: 'Reprova sozinho quem tira nota baixa; a equipe aprova o resto' };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Whitelist', 'A pessoa responde as perguntas no Discord, passo a passo. A equipe aprova (ou o bot corrige sozinho pela nota) e o cargo de liberado é dado na hora.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  const drawSwitch = () => {
    const on = ctx.guild.features?.whitelist === true;
    $('#switch', root).innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow('module-whitelist', on, `Whitelist ${on ? 'aberta' : 'fechada'}`, 'Fechada, o botão no Discord avisa que a whitelist está fechada.')}</div></div>`);
    $('[name=module-whitelist]', root).addEventListener('change', async (e) => {
      try {
        await ctx.saveSettings('modules', { whitelist: e.target.checked });
        await ctx.refreshGuild();
        drawSwitch();
      } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  drawSwitch();

  // ───────────── Pedidos ─────────────
  async function requestsView() {
    let status = 'pending';
    let search = '';
    body.innerHTML = String(html`<div class="grid grid-4" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="status" style="width:auto"><option value="pending">Aguardando a equipe</option><option value="approved">Aprovadas</option><option value="rejected">Reprovadas</option><option value="">Todas</option></select>
        <input class="input" id="search" placeholder="Buscar por usuário, ID do Discord ou ID na cidade" style="width:320px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/whitelist/responses${qs({ page, status, search })}`);
      const c = data.counts || {};
      $('#counts', body).innerHTML = String(html`${statCard('Total', c.total, 'checklist')}${statCard('Aguardando', c.pending, 'clock', 'warning')}${statCard('Aprovadas', c.approved, 'check', 'success')}${statCard('Reprovadas', c.rejected, 'x', 'danger')}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState(status === 'pending' ? 'Nenhuma whitelist aguardando.' : 'Nenhuma whitelist encontrada.', 'checklist')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>ID na cidade</th><th>Nota</th><th>Status</th><th>Enviada</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td>${r.id}</td><td><strong>${r.user_tag || r.user_id}</strong><div class="subtle small">${r.user_id}</div></td>
          <td class="mono">${r.game_id || '—'}</td><td>${r.score === null ? '—' : `${r.score}%`}</td><td>${statusBadge(r.status)}</td>
          <td title="${fmtDate(r.created_at)}">${fmtRelative(r.created_at)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${r.id}">${ic('eye')} ${r.status === 'pending' ? 'Analisar' : 'Ver'}</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = (e) => {
        const b = e.target.closest('[data-view]');
        if (b) openRequest(data.rows.find((r) => r.id === Number(b.dataset.view)), () => load(data.page));
      };
    };
    $('#status', body).addEventListener('change', (e) => { status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('whitelist:new', () => load());
    ctx.on('whitelist:updated', () => load());
    await load();
  }

  function openRequest(r, reload) {
    const pending = r.status === 'pending';
    const decide = async (status, button, close) => {
      let reason = null;
      if (status === 'rejected') {
        reason = await promptDialog({ title: 'Reprovar whitelist', label: 'Motivo (a pessoa recebe no privado, se o aviso estiver ligado)', danger: true, confirmLabel: 'Reprovar' });
        if (reason === null) return;
      }
      const res = await withLoading(button, () => ctx.api.post(`${ctx.base}/whitelist/responses/${r.id}/decide`, { status, reason: reason || undefined }), { success: status === 'approved' ? 'Whitelist aprovada' : 'Whitelist reprovada' });
      if (res) {
        if (res.warnings?.length) notify.warning('Feito, com avisos', res.warnings.join(' • '));
        close(); reload();
      }
    };
    modal({
      title: `Whitelist #${r.id} — ${r.user_tag || r.user_id}`,
      size: 'lg',
      body: html`<div class="kv" style="margin-bottom:16px">
          <div><span>Membro</span>${r.user_tag || '—'} (${r.user_id})</div>
          ${r.game_id ? html`<div><span>ID na cidade</span><span class="mono">${r.game_id}</span></div>` : ''}
          ${r.score !== null ? html`<div><span>Nota</span>${r.score}%</div>` : ''}
          <div><span>Status</span>${statusBadge(r.status)}</div>
          <div><span>Enviada em</span>${fmtDate(r.created_at)}</div>
          ${r.reviewer_tag ? html`<div><span>Avaliada por</span>${r.reviewer_tag} — ${fmtDate(r.decided_at)}</div>` : ''}
          ${r.reason ? html`<div><span>Motivo</span>${r.reason}</div>` : ''}</div>
        <div class="answers">${r.answers.map((a) => html`<div class="answer"><div class="subtle small">${a.question}</div>
          <div style="white-space:pre-wrap">${a.answer} ${a.correct === true ? html`<span class="badge success">Certa</span>` : a.correct === false ? html`<span class="badge danger">Errada</span>` : ''}</div></div>`)}</div>`,
      actions: pending ? [
        { label: 'Fechar' },
        { label: 'Reprovar', class: 'btn-danger', onClick: ({ button, close }) => decide('rejected', button, close) },
        { label: 'Aprovar', class: 'btn-success', onClick: ({ button, close }) => decide('approved', button, close) },
      ] : [{ label: 'Fechar' }],
    });
  }

  // ───────────── Perguntas ─────────────
  async function questionsView() {
    const s = await ctx.settings('whitelist');
    let questions = s.questions.map((q) => ({ ...q, options: [...(q.options || [])] }));
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Pergunta do ID</h3><p class="muted small">A primeira pergunta pode ser o ID da pessoa na cidade. Ele aparece no pedido e, com a integração FiveM, libera a whitelist na cidade quando aprovar.</p></div></div><div class="card-body">
        ${toggleRow('askGameId', s.askGameId, 'Perguntar o ID na cidade', 'O ID que aparece na tela quando a pessoa tenta entrar sem whitelist.')}
        <div class="grid grid-2" style="margin-top:12px"><div class="field"><label>Texto da pergunta</label><input class="input" id="gameIdLabel" maxlength="100" value="${s.gameIdLabel}"></div>
        <div class="field"><label>&nbsp;</label>${toggleRow('gameIdNumeric', s.gameIdNumeric, 'Aceitar só números', '')}</div></div></div></div>
      <div class="card"><div class="card-head"><div><h3>Perguntas</h3><p class="muted small">Até 25. Em perguntas de escolha, marque a resposta certa para o bot calcular a nota.</p></div>
        <div class="btn-group"><button class="btn btn-ghost" id="addText">${ic('plus')} Pergunta escrita</button><button class="btn btn-ghost" id="addChoice">${ic('plus')} Pergunta de escolha</button></div></div>
        <div class="card-body"><div id="qlist"></div></div>
        <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar perguntas</button></div></div>`);

    const qlist = $('#qlist', body);
    const draw = () => {
      if (!questions.length) { qlist.innerHTML = String(emptyState('Nenhuma pergunta ainda. Ex.: "O que é RDM?" com as opções e a resposta certa.', 'checklist')); return; }
      qlist.innerHTML = String(html`${questions.map((q, i) => html`<div class="card" data-q="${i}" style="margin-bottom:12px;background:var(--bg-2, transparent)"><div class="card-body">
        <div class="row-item" style="align-items:flex-start"><span class="badge">${i + 1}</span>
          <input class="input" data-k="text" style="flex:1" maxlength="300" value="${q.text}" placeholder="Escreva a pergunta">
          <span class="badge ${q.type === 'choice' ? 'primary' : ''}">${q.type === 'choice' ? 'Escolha' : 'Escrita'}</span>
          <button class="btn btn-ghost btn-sm" data-up title="Subir">↑</button><button class="btn btn-ghost btn-sm" data-down title="Descer">↓</button>
          <button class="btn btn-ghost btn-sm" data-del title="Remover">${ic('trash')}</button></div>
        ${q.type === 'choice' ? html`<div style="margin-top:10px">${q.options.map((o, j) => html`<div class="row-item" data-opt="${j}">
            <label class="small" title="Resposta certa" style="display:flex;gap:6px;align-items:center"><input type="radio" name="correct-${i}" data-correct="${j}" ${q.correct === j ? 'checked' : ''}> Certa</label>
            <input class="input" data-k="opt" style="flex:1" maxlength="100" value="${o}" placeholder="Opção ${j + 1}"><button class="btn btn-ghost btn-sm" data-delopt title="Remover opção">${ic('x')}</button></div>`)}
            <div class="btn-group"><button class="btn btn-ghost btn-sm" data-addopt>${ic('plus')} Opção</button><button class="btn btn-ghost btn-sm" data-nocorrect>Sem resposta certa</button></div></div>`
          : html`<div class="grid grid-2" style="margin-top:10px">${toggleRow(`para-${i}`, q.paragraph, 'Resposta longa', 'Caixa maior, até 1000 letras.')}
            <div class="field"><label>Mínimo de letras</label><input class="input" type="number" min="0" max="1000" data-k="minLength" value="${q.minLength || 0}"></div></div>`}
      </div></div>`)}`);
    };
    // Lê o que está na tela antes de redesenhar, para não perder o que foi digitado.
    const sync = () => {
      $$('[data-q]', qlist).forEach((card) => {
        const q = questions[Number(card.dataset.q)];
        q.text = $('[data-k=text]', card).value;
        if (q.type === 'choice') q.options = $$('[data-k=opt]', card).map((x) => x.value);
        else {
          q.paragraph = $(`[name=para-${card.dataset.q}]`, card).checked;
          q.minLength = Number($('[data-k=minLength]', card).value) || 0;
        }
      });
    };
    qlist.addEventListener('change', (e) => {
      const r = e.target.closest('[data-correct]');
      if (r) questions[Number(r.closest('[data-q]').dataset.q)].correct = Number(r.dataset.correct);
    });
    qlist.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const card = b.closest('[data-q]');
      const i = Number(card.dataset.q);
      sync();
      const q = questions[i];
      if (b.hasAttribute('data-del')) questions.splice(i, 1);
      else if (b.hasAttribute('data-up') && i > 0) [questions[i - 1], questions[i]] = [questions[i], questions[i - 1]];
      else if (b.hasAttribute('data-down') && i < questions.length - 1) [questions[i + 1], questions[i]] = [questions[i], questions[i + 1]];
      else if (b.hasAttribute('data-addopt')) { if (q.options.length >= 25) return notify.warning('Máximo de 25 opções.'); q.options.push(''); }
      else if (b.hasAttribute('data-nocorrect')) q.correct = null;
      else if (b.hasAttribute('data-delopt')) {
        const j = Number(b.closest('[data-opt]').dataset.opt);
        q.options.splice(j, 1);
        if (q.correct === j) q.correct = null; else if (q.correct > j) q.correct -= 1;
      } else return;
      draw();
    });
    const add = (type) => {
      sync();
      if (questions.length >= 25) return notify.warning('Máximo de 25 perguntas.');
      questions.push(type === 'choice' ? { type, text: '', options: ['', ''], correct: null, paragraph: false, minLength: 0 } : { type, text: '', options: [], correct: null, paragraph: false, minLength: 0 });
      draw();
    };
    $('#addText', body).addEventListener('click', () => add('text'));
    $('#addChoice', body).addEventListener('click', () => add('choice'));
    $('#save', body).addEventListener('click', (e) => {
      sync();
      const clean = questions.map((q) => ({ ...q, text: q.text.trim(), options: q.type === 'choice' ? q.options.map((o) => o.trim()).filter(Boolean) : [] }));
      if (clean.some((q) => q.text.length < 3)) return notify.warning('Escreva todas as perguntas (pelo menos 3 letras).');
      if (clean.some((q) => q.type === 'choice' && q.options.length < 2)) return notify.warning('Perguntas de escolha precisam de pelo menos 2 opções.');
      clean.forEach((q) => { if (q.type === 'choice' && q.correct !== null && q.correct >= q.options.length) q.correct = null; });
      return withLoading(e.currentTarget, () => ctx.saveSettings('whitelist', {
        questions: clean, askGameId: $('[name=askGameId]', body).checked, gameIdNumeric: $('[name=gameIdNumeric]', body).checked,
        gameIdLabel: $('#gameIdLabel', body).value.trim() || 'Qual é o seu ID na cidade?',
      }), { success: 'Perguntas salvas' });
    });
    draw();
  }

  // ───────────── Configuração e painel ─────────────
  async function setupView() {
    const [s, st] = await Promise.all([ctx.settings('whitelist'), ctx.api.get(`${ctx.base}/whitelist/status`)]);
    body.innerHTML = String(html`${st.problems.length ? html`<div class="callout warning" style="margin-bottom:16px"><strong>Falta configurar:</strong><ul style="margin:6px 0 0 18px">${st.problems.map((p) => html`<li>${p}</li>`)}</ul></div>` : ''}
      <div class="card"><div class="card-head"><div><h3>Como a whitelist é avaliada</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Modo</label><select class="select" id="mode">${Object.entries(MODES).map(([k, l]) => html`<option value="${k}" ${s.mode === k ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field"><label>Nota mínima (%)</label><input class="input" type="number" min="0" max="100" id="minScore" value="${s.minScore}"><span class="help">Conta só as perguntas de escolha com resposta certa.</span></div>
        <div class="field"><label>Canal da equipe</label><div id="reviewChannel"></div><span class="help">Onde os pedidos chegam com os botões Aprovar e Reprovar.</span></div>
        <div class="field"><label>Quem pode avaliar</label><div id="reviewerRoles"></div><span class="help">Quem pode "Gerenciar servidor" sempre pode.</span></div>
        <div class="field"><label>Cargo(s) ao ser aprovado</label><div id="approvedRoles"></div></div>
        <div class="field"><label>Cargos removidos ao ser aprovado</label><div id="removedRoles"></div><span class="help">Ex.: "Sem whitelist".</span></div>
        <div class="field"><label>Espera para tentar de novo (horas)</label><input class="input" type="number" min="0" max="720" id="cooldownHours" value="${s.cooldownHours}"><span class="help">Depois de reprovado. 0 = pode tentar na hora.</span></div>
        <div class="field"><label>Máximo de tentativas</label><input class="input" type="number" min="0" max="50" id="maxAttempts" value="${s.maxAttempts}"><span class="help">0 = sem limite.</span></div>
        <div class="field"><label>Tempo para responder (minutos)</label><input class="input" type="number" min="2" max="14" id="timeLimitMinutes" value="${s.timeLimitMinutes}"><span class="help">Máximo de 14 (limite do Discord).</span></div>
      </div>
      ${toggleRow('mentionReviewers', s.mentionReviewers, 'Marcar a equipe quando chegar pedido', '')}
      ${toggleRow('dmResult', s.dmResult, 'Avisar o resultado no privado', '')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Mensagem da whitelist</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar mensagem' : 'Publicar mensagem'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Canal</label><div id="panelChannel"></div></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Emoji do botão</label><input class="input" id="buttonEmoji" maxlength="64" value="${s.buttonEmoji}"></div>
      </div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = {
      reviewChannel: mount(body, '#reviewChannel', await channelPicker(ctx, s.reviewChannel)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
      reviewerRoles: mount(body, '#reviewerRoles', await rolePicker(ctx, s.reviewerRoles)),
      approvedRoles: mount(body, '#approvedRoles', await rolePicker(ctx, s.approvedRoles, { manageableOnly: true })),
      removedRoles: mount(body, '#removedRoles', await rolePicker(ctx, s.removedRoles, { manageableOnly: true })),
    };
    const editor = await editorFor(ctx, s.panel, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn success">${$('#buttonEmoji', body)?.value || ''} ${$('#buttonLabel', body)?.value || 'Fazer whitelist'}</span></div>`,
    });
    $('#editor', body).appendChild(editor.el);
    $$('#buttonLabel, #buttonEmoji', body).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
    const num = (id) => Number($(`#${id}`, body).value) || 0;
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || (Array.isArray(s[k]) ? [] : null)])),
      mode: $('#mode', body).value, minScore: num('minScore'), cooldownHours: num('cooldownHours'), maxAttempts: num('maxAttempts'),
      timeLimitMinutes: Math.min(14, Math.max(2, num('timeLimitMinutes'))),
      mentionReviewers: $('[name=mentionReviewers]', body).checked, dmResult: $('[name=dmResult]', body).checked,
      panel: editor.getValue(), buttonLabel: $('#buttonLabel', body).value.trim() || 'Fazer whitelist', buttonEmoji: $('#buttonEmoji', body).value.trim(),
    });
    $('#save', body).addEventListener('click', async (e) => {
      if (await withLoading(e.currentTarget, () => ctx.saveSettings('whitelist', collect()), { success: 'Whitelist salva' })) setupView();
    });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da mensagem.');
      if (!(await withLoading(btn, () => ctx.saveSettings('whitelist', collect())))) return;
      if (ctx.guild.features?.whitelist !== true && await confirmDialog({ title: 'Abrir a whitelist?', message: 'A whitelist está fechada. Quer abrir agora? Fechada, o botão não funciona.', confirmLabel: 'Abrir' })) {
        await ctx.saveSettings('modules', { whitelist: true }); await ctx.refreshGuild(); drawSwitch();
      }
      const r = await withLoading(btn, () => ctx.api.post(`${ctx.base}/whitelist/publish`), { success: 'Mensagem publicada no Discord' });
      if (r) setupView();
    });
  }

  const views = { requests: requestsView, questions: questionsView, setup: setupView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'requests', label: 'Pedidos' }, { id: 'questions', label: 'Perguntas' }, { id: 'setup', label: 'Configurar e publicar' }], 'requests', show));
  await show('requests');
}
