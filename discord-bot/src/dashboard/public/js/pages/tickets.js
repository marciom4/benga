import { html, raw, ic, $, $$, notify, withLoading, modal, confirmDialog, promptDialog, fmtDate, fmtRelative, fmtDuration, fmtNumber, pager, emptyState, statusBadge, debounce, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, moduleDisabledNotice } from '../components/common.js';
import { createQuestionsEditor } from '../components/questions.js';
import { qs } from '../api.js';

const STYLE_CLASS = { Primary: 'primary', Secondary: '', Success: 'success', Danger: 'danger' };
const STYLE_LABEL = { Primary: 'Azul', Secondary: 'Cinza', Success: 'Verde', Danger: 'Vermelho' };

const defaultPanelMessage = () => ({ content: '', embeds: [{ title: '🎫 Central de atendimento', description: 'Precisa de ajuda? Fale com a nossa equipe.\n\n> 📂 Escolha a categoria abaixo\n> 🔒 Um canal só seu é aberto\n> ⚡ A equipe responde o mais rápido possível\n\n-# Não abra tickets sem motivo.', color: '#22c55e', fields: [] }], buttons: [] });
const defaultWelcome = () => ({ content: '', embeds: [{ title: '🎫 Ticket #{ticket.number} · {category}', description: 'Olá {user}, obrigado por entrar em contato!\n\n> ✍️ Conte com detalhes o que você precisa\n> 📎 Mande prints, se tiver\n> ⏳ Aguarde, a equipe já foi avisada\n\n-# Use os botões abaixo para chamar a equipe ou fechar o ticket.', color: '#22c55e', fields: [] }], buttons: [] });

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Tickets', 'Atendimento por canais privados com transcript, avaliação e logs.')}${moduleDisabledNotice(ctx, 'tickets', 'Tickets')}<div id="stats" class="grid grid-4" style="margin-bottom:18px"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  const loadStats = async () => {
    const s = await ctx.api.get(`${ctx.base}/tickets/stats`);
    $('#stats', root).innerHTML = String(html`
      <div class="card stat"><div class="stat-icon warning">${ic('ticket')}</div><div class="label">Abertos</div><div class="value">${fmtNumber(s.open || 0)}</div></div>
      <div class="card stat"><div class="stat-icon">${ic('inbox')}</div><div class="label">Total</div><div class="value">${fmtNumber(s.total || 0)}</div></div>
      <div class="card stat"><div class="stat-icon success">${ic('star')}</div><div class="label">Avaliação média</div><div class="value">${s.avgRating ? Number(s.avgRating).toFixed(1) : '—'}</div><div class="hint">${s.ratings || 0} avaliações</div></div>
      <div class="card stat"><div class="stat-icon info">${ic('clock')}</div><div class="label">Tempo médio</div><div class="value">${fmtDuration(s.avgDuration)}</div></div>`);
  };

  // ───────────── Tickets list ─────────────
  async function listView() {
    const state = { page: 1, status: '', search: '' };
    body.innerHTML = String(html`<div class="card"><div class="card-body">
      <div class="toolbar"><input class="input" id="search" placeholder="Buscar por usuário, categoria, nº ou motivo">
        <select class="select" id="status"><option value="">Todos</option><option value="open">Abertos</option><option value="closed">Fechados</option></select></div>
      <div id="table"></div></div></div>`);
    const load = async () => {
      if (!$('#table', body)) return;
      const data = await ctx.api.get(`${ctx.base}/tickets${qs({ page: state.page, status: state.status, search: state.search })}`);
      const table = $('#table', body);
      if (!table) return;
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhum ticket encontrado.', 'ticket')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Usuário</th><th>Categoria</th><th>Status</th><th>Atendente</th><th>Avaliação</th><th>Aberto</th><th></th></tr></thead><tbody>
        ${data.rows.map((t) => html`<tr><td class="mono">#${t.number}</td><td>${t.opener_tag || t.opener_id}</td><td>${t.category_name || '—'}</td><td>${statusBadge(t.status)}</td>
          <td class="mono small">${t.claimed_by || '—'}</td><td>${t.rating ? '⭐'.repeat(t.rating) : '—'}</td><td class="nowrap" title="${fmtDate(t.opened_at)}">${fmtRelative(t.opened_at)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${t.id}">${ic('eye')} Detalhes</button></td></tr>`)}
      </tbody></table></div>`);
      table.appendChild(pager(data, (p) => { state.page = p; load(); }));
    };
    $('#search', body).addEventListener('input', debounce((e) => { state.search = e.target.value; state.page = 1; load(); }, 350));
    $('#status', body).addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; load(); });
    body.onclick = (e) => {
      const b = e.target.closest('[data-view]');
      if (b) openTicket(Number(b.dataset.view), load);
    };
    ctx.on('ticket:opened', load);
    ctx.on('ticket:closed', load);
    await load();
  }

  async function openTicket(id, reload) {
    const t = await ctx.api.get(`${ctx.base}/tickets/${id}`);
    const transcriptUrl = `/api${ctx.base}/tickets/${t.id}/transcript`;
    const m = modal({
      title: `Ticket #${t.number}`,
      size: 'lg',
      body: html`<div class="grid grid-3" style="gap:12px">
        <div><div class="label">Status</div>${statusBadge(t.status)}</div>
        <div><div class="label">Categoria</div>${t.category_name || '—'}</div>
        <div><div class="label">Aberto por</div>${t.opener_tag || ''} <span class="mono subtle">${t.opener_id}</span></div>
        <div><div class="label">Aberto em</div>${fmtDate(t.opened_at)}</div>
        <div><div class="label">Fechado em</div>${fmtDate(t.closed_at)}</div>
        <div><div class="label">Fechado por</div><span class="mono">${t.closed_by || '—'}</span></div>
        <div><div class="label">Atendente</div><span class="mono">${t.claimed_by || '—'}</span></div>
        <div><div class="label">Mensagens</div>${t.message_count || '—'}</div>
        <div><div class="label">Avaliação</div>${t.rating ? '⭐'.repeat(t.rating) : '—'}</div>
      </div>
      ${t.close_reason ? html`<div class="divider"></div><div class="label">Motivo do fechamento</div><p style="margin:4px 0 0">${t.close_reason}</p>` : ''}
      ${t.rating_comment ? html`<div class="divider"></div><div class="label">Comentário da avaliação</div><p style="margin:4px 0 0">${t.rating_comment}</p>` : ''}
      ${t.answers?.length ? html`<div class="divider"></div><div class="label" style="margin-bottom:8px">Respostas do formulário</div>${t.answers.map((a) => html`<div style="margin-bottom:10px"><strong>${a.question}</strong><div class="muted">${a.answer}</div></div>`)}` : ''}`,
      actions: [
        ...(t.transcript_file ? [
          { label: raw(`${ic('eye')} Ver transcript`), onClick: () => window.open(transcriptUrl, '_blank', 'noopener') },
          { label: raw(`${ic('download')} Baixar`), onClick: () => window.open(`${transcriptUrl}?download=1`, '_blank', 'noopener') },
        ] : []),
        ...(t.status === 'open' ? [{
          label: 'Fechar ticket', class: 'btn-danger',
          onClick: async ({ button, close }) => {
            const reason = await promptDialog({ title: 'Fechar ticket', label: 'Motivo do fechamento', confirmLabel: 'Fechar ticket', danger: true });
            if (reason === null) return;
            const ok = await withLoading(button, () => ctx.api.post(`${ctx.base}/tickets/${t.id}/close`, { reason }), { success: 'Ticket fechado' });
            if (ok) { close(); reload?.(); loadStats(); }
          },
        }] : []),
      ],
    });
    return m;
  }

  // ───────────── Panels ─────────────
  async function panelsView() {
    const panels = await ctx.api.get(`${ctx.base}/ticket-panels`);
    const channels = await ctx.channels();
    const chName = (id) => channels.find((c) => c.id === id)?.name;
    body.innerHTML = String(html`<div class="btn-group" style="margin-bottom:16px"><button class="btn btn-primary" id="new-panel">${ic('plus')} Novo painel</button></div>
      ${panels.length ? panels.map((p) => html`<div class="card"><div class="card-head"><div><h3>${p.name}</h3><p>${p.channel_id ? `#${chName(p.channel_id) || p.channel_id}` : 'Sem canal definido'} • ${p.style === 'select' ? 'Menu de seleção' : 'Botões'} • ${p.categories.length} categoria(s) ${p.message_id ? '• Publicado' : '• Não publicado'}</p></div>
        <div class="btn-group">
          <button class="btn btn-success btn-sm" data-publish="${p.id}">${ic('send')} ${p.message_id ? 'Atualizar no Discord' : 'Publicar'}</button>
          <button class="btn btn-ghost btn-sm" data-edit-panel="${p.id}">${ic('edit')} Editar</button>
          <button class="btn btn-danger btn-sm btn-icon" data-del-panel="${p.id}" title="Excluir">${ic('trash')}</button></div></div>
        <div class="card-body">
          <div class="table-wrap"><table class="table"><thead><tr><th>Categoria</th><th>Botão</th><th>Cargos responsáveis</th><th>Perguntas</th><th></th></tr></thead><tbody>
          ${p.categories.length ? p.categories.map((c) => html`<tr><td>${c.emoji || ''} <strong>${c.name}</strong><div class="subtle small">${c.description || ''}</div></td>
            <td><span class="badge ${STYLE_CLASS[c.button_style]}">${STYLE_LABEL[c.button_style]}</span></td><td>${c.support_roles.length}</td><td>${c.questions.length}</td>
            <td class="actions"><button class="btn btn-ghost btn-xs" data-edit-cat="${c.id}" data-panel="${p.id}">${ic('edit')}</button> <button class="btn btn-danger btn-xs" data-del-cat="${c.id}">${ic('trash')}</button></td></tr>`) : html`<tr><td colspan="5" class="subtle">Nenhuma categoria. Adicione pelo menos uma antes de publicar.</td></tr>`}
          </tbody></table></div>
          <div class="btn-group" style="margin-top:12px"><button class="btn btn-ghost btn-sm" data-new-cat="${p.id}">${ic('plus')} Adicionar categoria</button></div>
        </div></div>`) : html`<div class="card">${emptyState('Nenhum painel criado. Crie um painel para que os membros possam abrir tickets.', 'ticket')}</div>`}`);

    const find = (id) => panels.find((p) => p.id === Number(id));
    body.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      const d = t.dataset;
      if (t.id === 'new-panel') return panelModal(null);
      if (d.editPanel) return panelModal(find(d.editPanel));
      if (d.publish) return withLoading(t, async () => { await ctx.api.post(`${ctx.base}/ticket-panels/${d.publish}/publish`); panelsView(); }, { success: 'Painel publicado no Discord' });
      if (d.delPanel) {
        if (!(await confirmDialog({ title: 'Excluir painel', message: 'O painel, suas categorias e a mensagem no Discord serão excluídos. Tickets existentes continuam no histórico.', confirmLabel: 'Excluir', danger: true }))) return null;
        return withLoading(t, async () => { await ctx.api.del(`${ctx.base}/ticket-panels/${d.delPanel}`); panelsView(); }, { success: 'Painel excluído' });
      }
      if (d.newCat) return categoryModal(find(d.newCat), null);
      if (d.editCat) { const p = find(d.panel); return categoryModal(p, p.categories.find((c) => c.id === Number(d.editCat))); }
      if (d.delCat) {
        if (!(await confirmDialog({ title: 'Excluir categoria', message: 'Lembre-se de atualizar o painel no Discord depois.', confirmLabel: 'Excluir', danger: true }))) return null;
        return withLoading(t, async () => { await ctx.api.del(`${ctx.base}/ticket-categories/${d.delCat}`); panelsView(); }, { success: 'Categoria excluída' });
      }
      return null;
    };
  }

  async function panelModal(panel) {
    let m = null;
    const editor = await editorFor(ctx, panel?.message || defaultPanelMessage(), {
      extraPreview: () => {
        const style = (m && $('#p-style', m.root)?.value) || panel?.style || 'buttons';
        const cats = panel?.categories?.length ? panel.categories : [{ name: 'Suporte', emoji: '🎫', button_style: 'Primary' }];
        return style === 'select'
          ? html`<div class="dc-select"><span>${(m && $('#p-placeholder', m.root)?.value) || 'Selecione uma categoria'}</span><span>⌄</span></div>`
          : html`<div class="dc-buttons">${cats.map((c) => html`<span class="dc-btn ${STYLE_CLASS[c.button_style]}">${c.emoji || ''} ${c.name}</span>`)}</div>`;
      },
    });
    m = modal({
      title: panel ? `Editar painel: ${panel.name}` : 'Novo painel de tickets',
      size: 'xl',
      body: html`<div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Nome interno</label><input class="input" id="p-name" maxlength="60" value="${panel?.name || 'Atendimento'}"></div>
        <div class="field"><label>Canal do painel</label><div id="p-channel"></div></div>
        <div class="field"><label>Estilo</label><select class="select" id="p-style"><option value="buttons" ${panel?.style !== 'select' ? 'selected' : ''}>Botões (até 20 categorias)</option><option value="select" ${panel?.style === 'select' ? 'selected' : ''}>Menu de seleção (até 25)</option></select></div>
        <div class="field"><label>Texto do menu de seleção</label><input class="input" id="p-placeholder" maxlength="150" value="${panel?.placeholder || ''}" placeholder="Selecione uma categoria"></div>
      </div><div id="p-editor"></div>`,
      actions: [
        { label: 'Cancelar' },
        {
          label: raw(`${ic('save')} Salvar painel`), class: 'btn-primary',
          onClick: async ({ button, close }) => {
            const data = { name: $('#p-name', m.root).value.trim(), channel_id: channel.getValue(), style: $('#p-style', m.root).value, placeholder: $('#p-placeholder', m.root).value.trim(), message: editor.getValue() };
            const ok = await withLoading(button, () => (panel ? ctx.api.put(`${ctx.base}/ticket-panels/${panel.id}`, data) : ctx.api.post(`${ctx.base}/ticket-panels`, data)), { success: 'Painel salvo' });
            if (ok) { close(); panelsView(); }
          },
        },
      ],
    });
    const channel = mount(m.root, '#p-channel', await channelPicker(ctx, panel?.channel_id));
    $('#p-editor', m.root).appendChild(editor.el);
    $('#p-style', m.root).addEventListener('change', editor.refreshPreview);
    $('#p-placeholder', m.root).addEventListener('input', editor.refreshPreview);
  }

  async function categoryModal(panel, cat) {
    const editor = await editorFor(ctx, cat?.welcome || defaultWelcome(), { variables: ['{user}', '{user.name}', '{ticket.number}', '{category}', '{server}', '{channel}'], showButtons: true });
    const questions = createQuestionsEditor(cat?.questions || [], { max: 5 });
    const m = modal({
      title: cat ? `Editar categoria: ${cat.name}` : `Nova categoria — ${panel.name}`,
      size: 'xl',
      body: html`<div class="form-grid">
        <div class="field"><label>Nome</label><input class="input" id="c-name" maxlength="80" value="${cat?.name || ''}" placeholder="Ex: Suporte técnico"></div>
        <div class="field"><label>Descrição (menu de seleção)</label><input class="input" id="c-desc" maxlength="100" value="${cat?.description || ''}"></div>
        <div class="field"><label>Emoji</label><input class="input" id="c-emoji" maxlength="64" value="${cat?.emoji || ''}" placeholder="🎫 ou <:nome:id>"></div>
        <div class="field"><label>Cor do botão</label><select class="select" id="c-style">${Object.entries(STYLE_LABEL).map(([k, v]) => html`<option value="${k}" ${(cat?.button_style || 'Primary') === k ? 'selected' : ''}>${v}</option>`)}</select></div>
        <div class="field"><label>Categoria do Discord (onde os canais serão criados)</label><div id="c-parent"></div></div>
        <div class="field"><label>Nome do canal</label><input class="input" id="c-naming" maxlength="90" value="${cat?.naming || 'ticket-{number}'}"><span class="help">Variáveis: {number} {user} {category}</span></div>
        <div class="field full"><label>Cargos responsáveis (veem e atendem os tickets)</label><div id="c-roles"></div></div>
        <div class="field"><label>Posição</label><input class="input" type="number" id="c-pos" min="0" max="100" value="${cat?.position || 0}"></div>
      </div>
      <div class="divider"></div><h3 style="font-size:15px;margin-bottom:4px">Formulário de abertura</h3><p class="muted small" style="margin-top:0">Perguntas exibidas antes de criar o ticket (até 5). Deixe vazio para abrir direto.</p><div id="c-questions"></div>
      <div class="divider"></div><h3 style="font-size:15px;margin-bottom:12px">Mensagem automática de abertura</h3><div id="c-editor"></div>`,
      actions: [
        { label: 'Cancelar' },
        {
          label: raw(`${ic('save')} Salvar categoria`), class: 'btn-primary',
          onClick: async ({ button, close }) => {
            const data = {
              name: $('#c-name', m.root).value.trim(), description: $('#c-desc', m.root).value.trim(), emoji: $('#c-emoji', m.root).value.trim(),
              button_style: $('#c-style', m.root).value, parent_id: parent.getValue(), support_roles: roles.getValue(), naming: $('#c-naming', m.root).value.trim(),
              position: Number($('#c-pos', m.root).value) || 0, questions: questions.getValue(), welcome: editor.getValue(),
            };
            const ok = await withLoading(button, () => (cat ? ctx.api.put(`${ctx.base}/ticket-categories/${cat.id}`, data) : ctx.api.post(`${ctx.base}/ticket-panels/${panel.id}/categories`, data)), { success: 'Categoria salva. Atualize o painel no Discord para refletir mudanças nos botões.' });
            if (ok) { close(); panelsView(); }
          },
        },
      ],
    });
    const parent = mount(m.root, '#c-parent', await channelPicker(ctx, cat?.parent_id, { kind: 'category' }));
    const roles = mount(m.root, '#c-roles', await rolePicker(ctx, cat?.support_roles || []));
    $('#c-questions', m.root).appendChild(questions.el);
    $('#c-editor', m.root).appendChild(editor.el);
  }

  // ───────────── Settings ─────────────
  async function settingsView() {
    const s = await ctx.settings('tickets');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Configurações de tickets</h3><p>Limites, transcript, avaliação e permissões.</p></div></div><div class="card-body">
      <div class="form-grid">
        <div class="field"><label>Limite de tickets abertos por usuário</label><input class="input" type="number" id="max" min="1" max="20" value="${s.maxOpenPerUser}"></div>
        <div class="field"><label>Atraso para excluir o canal (segundos)</label><input class="input" type="number" id="delay" min="0" max="300" value="${s.closeDelaySeconds}"></div>
        <div class="field"><label>Canal de transcripts</label><div id="transcript"></div><span class="help">Se vazio, o transcript é enviado ao canal de logs de tickets.</span></div>
        <div class="field"><label>Canal de avaliações</label><div id="rating"></div></div>
        <div class="field full"><label>Cargos impedidos de abrir tickets</label><div id="blacklist"></div></div>
      </div>
      <div class="divider"></div>
      ${toggleRow('ratingEnabled', s.ratingEnabled, 'Sistema de avaliação', 'Envia ao usuário, por DM, botões de 1 a 5 estrelas ao fechar o ticket.')}
      ${toggleRow('dmTranscript', s.dmTranscript, 'Enviar transcript ao usuário', 'Anexa o transcript HTML na DM de fechamento.')}
      ${toggleRow('requireCloseReason', s.requireCloseReason, 'Exigir motivo de fechamento')}
      ${toggleRow('allowMemberClose', s.allowMemberClose, 'Usuário pode fechar o próprio ticket')}
      ${toggleRow('pingSupport', s.pingSupport, 'Mencionar cargos responsáveis na abertura')}
      ${toggleRow('pingOpener', s.pingOpener, 'Mencionar o usuário na abertura')}
      <div class="divider"></div>
      <h4 style="margin:0 0 6px">Central do atendimento</h4>
      <p class="help" style="margin:0 0 12px">Painel de botões que a equipe usa dentro de cada ticket (assumir, saudar, chamar, mover, renomear...).</p>
      <div class="form-grid">
        <div class="field full"><label>Mensagem do botão "Saudar"</label><textarea class="input" id="greet" rows="3" maxlength="1500">${s.greetMessage || ''}</textarea><span class="help">Use {user} (membro), {staff} (atendente), {server} e {number} (número do ticket).</span></div>
        <div class="field"><label>Espera para chamar a equipe de novo (minutos)</label><input class="input" type="number" id="cooldown" min="1" max="240" value="${s.staffCallCooldownMinutes ?? 10}"></div>
      </div>
      <label style="display:block;margin:10px 0 6px;font-weight:600">Respostas prontas</label>
      <div id="quick"></div>
      <button class="btn btn-ghost btn-sm" id="addQuick" type="button">${ic('plus')} Adicionar resposta</button>
    </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const transcript = mount(body, '#transcript', await channelPicker(ctx, s.transcriptChannel));
    const rating = mount(body, '#rating', await channelPicker(ctx, s.ratingChannel));
    const blacklist = mount(body, '#blacklist', await rolePicker(ctx, s.blacklistRoles));
    let quick = (s.quickReplies || []).map((q) => ({ ...q }));
    const readQuick = () => { quick = $$('.qr-row', body).map((r) => ({ label: $('.qr-label', r).value.trim(), content: $('.qr-content', r).value.trim() })); };
    const drawQuick = () => {
      $('#quick', body).innerHTML = quick.length ? quick.map((q, i) => String(html`<div class="qr-row" style="display:grid;grid-template-columns:minmax(120px,200px) 1fr auto;gap:8px;margin-bottom:8px">
        <input class="input qr-label" maxlength="80" placeholder="Nome (ex.: Pedir print)" value="${q.label}">
        <textarea class="input qr-content" rows="2" maxlength="1500" placeholder="Texto enviado no ticket">${q.content}</textarea>
        <button class="btn btn-ghost btn-sm" type="button" data-rm="${i}" title="Remover">${ic('trash')}</button></div>`)).join('') : '<p class="help">Nenhuma resposta pronta.</p>';
    };
    drawQuick();
    $('#addQuick', body).addEventListener('click', () => { readQuick(); if (quick.length >= 25) return notify.error('Limite', 'Máximo de 25 respostas.'); quick.push({ label: '', content: '' }); drawQuick(); });
    $('#quick', body).addEventListener('click', (e) => { const btn = e.target.closest('[data-rm]'); if (!btn) return; readQuick(); quick.splice(Number(btn.dataset.rm), 1); drawQuick(); });
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('tickets', {
      maxOpenPerUser: Number($('#max', body).value), closeDelaySeconds: Number($('#delay', body).value),
      transcriptChannel: transcript.getValue(), ratingChannel: rating.getValue(), blacklistRoles: blacklist.getValue(),
      greetMessage: $('#greet', body).value, staffCallCooldownMinutes: Number($('#cooldown', body).value),
      quickReplies: (readQuick(), quick.filter((q) => q.label && q.content)),
      ...Object.fromEntries($$('.toggle-row input', body).map((i) => [i.name, i.checked])),
    }), { success: 'Configurações de tickets salvas' }));
  }

  const views = { list: listView, panels: panelsView, settings: settingsView };
  $('#tabs', root).replaceWith(tabs([{ id: 'list', label: 'Histórico de tickets' }, { id: 'panels', label: 'Painéis e categorias' }, { id: 'settings', label: 'Configurações' }], 'list', (id) => { body.onclick = null; views[id]().catch((err) => notify.error('Erro', err.message)); }));
  ctx.on('ticket:opened', loadStats);
  ctx.on('ticket:closed', loadStats);
  await Promise.all([loadStats(), listView()]);
}
