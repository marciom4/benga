import { html, ic, $, $$, notify, withLoading, modal, promptDialog, fmtDate, fmtRelative, fmtNumber, pager, emptyState, statusBadge, debounce, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, moduleDisabledNotice } from '../components/common.js';
import { qs } from '../api.js';

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${fmtNumber(value)}</div></div>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Sugestões', 'Receba ideias da comunidade com votação e decisões registradas.')}
    ${moduleDisabledNotice(ctx, 'suggestions', 'Sugestões')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function listView() {
    let status = '';
    let search = '';
    body.innerHTML = String(html`<div class="grid grid-4" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="status" style="width:auto"><option value="">Todas</option><option value="pending">Pendentes</option><option value="approved">Aprovadas</option><option value="rejected">Recusadas</option></select>
        <input class="input" id="search" placeholder="Buscar por título ou conteúdo" style="width:260px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);

    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/suggestions${qs({ page, status, search })}`);
      const c = data.counts || {};
      $('#counts', body).innerHTML = String(html`${statCard('Total', c.total, 'bulb')}${statCard('Pendentes', c.pending, 'clock', 'warning')}${statCard('Aprovadas', c.approved, 'check', 'success')}${statCard('Recusadas', c.rejected, 'x', 'danger')}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhuma sugestão encontrada.', 'bulb')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Sugestão</th><th>Autor</th><th>Votos</th><th>Status</th><th>Enviada</th><th></th></tr></thead><tbody>
        ${data.rows.map((s) => html`<tr><td>${s.number}</td><td class="truncate" style="max-width:320px"><strong>${s.title}</strong></td>
          <td>${s.anonymous ? html`<span class="badge">Anônimo</span>` : s.user_tag || s.user_id}</td>
          <td class="nowrap"><span class="badge success">▲ ${s.upvotes}</span> <span class="badge danger">▼ ${s.downvotes}</span></td>
          <td>${statusBadge(s.status)}</td><td title="${fmtDate(s.created_at)}">${fmtRelative(s.created_at)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${s.id}">${ic('eye')} Ver</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = (e) => {
        const b = e.target.closest('[data-view]');
        if (b) openSuggestion(data.rows.find((s) => s.id === Number(b.dataset.view)), () => load(data.page));
      };
    };
    $('#status', body).addEventListener('change', (e) => { status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('suggestion:new', () => load());
    ctx.on('suggestion:updated', () => load());
    await load();
  }

  function openSuggestion(s, reload) {
    const decide = async (status, button, close) => {
      const reason = await promptDialog({ title: status === 'approved' ? 'Aprovar sugestão' : 'Recusar sugestão', label: 'Justificativa (opcional, exibida publicamente)', confirmLabel: status === 'approved' ? 'Aprovar' : 'Recusar', danger: status === 'rejected' });
      if (reason === null) return;
      const res = await withLoading(button, () => ctx.api.post(`${ctx.base}/suggestions/${s.id}/decision`, { status, reason: reason || undefined }), { success: 'Decisão registrada' });
      if (res) { close(); reload(); }
    };
    const link = s.channel_id && s.message_id ? `https://discord.com/channels/${ctx.guildId}/${s.channel_id}/${s.message_id}` : null;
    modal({
      title: `Sugestão #${s.number}`,
      size: 'lg',
      body: html`<h3 style="margin-bottom:8px">${s.title}</h3><div class="answer" style="white-space:pre-wrap;margin-bottom:16px">${s.content}</div>
        <div class="kv"><div><span>Autor</span>${s.anonymous ? 'Anônimo' : s.user_tag || s.user_id}</div><div><span>Status</span>${statusBadge(s.status)}</div>
          <div><span>Votos</span>▲ ${s.upvotes} · ▼ ${s.downvotes}</div><div><span>Enviada em</span>${fmtDate(s.created_at)}</div>
          ${s.decided_tag ? html`<div><span>Decidida por</span>${s.decided_tag} — ${fmtDate(s.decided_at)}</div>` : ''}
          ${s.decision_reason ? html`<div><span>Justificativa</span>${s.decision_reason}</div>` : ''}
          ${link ? html`<div><span>Mensagem</span><a href="${link}" target="_blank" rel="noopener">Abrir no Discord ${ic('external')}</a></div>` : ''}</div>`,
      actions: s.status === 'pending' ? [
        { label: 'Fechar' },
        { label: 'Recusar', class: 'btn-danger', onClick: ({ button, close }) => decide('rejected', button, close) },
        { label: 'Aprovar', class: 'btn-success', onClick: ({ button, close }) => decide('approved', button, close) },
      ] : [{ label: 'Fechar' }],
    });
  }

  async function settingsView() {
    const s = await ctx.settings('suggestions');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Canais e permissões</h3><p>Onde as sugestões são publicadas e quem pode decidir.</p></div></div><div class="card-body">
        <div class="form-grid">
          <div class="field"><label>Canal de sugestões</label><div id="channel"></div><span class="help">As sugestões aprovadas para votação aparecem aqui. Também é usado pelo comando /sugerir.</span></div>
          <div class="field"><label>Cargos que podem aprovar/recusar</label><div id="reviewerRoles"></div><span class="help">Administradores sempre podem decidir.</span></div>
        </div><div class="divider"></div>
        ${toggleRow('createThread', s.createThread, 'Criar tópico de discussão', 'Abre um tópico em cada sugestão para conversa.')}
        ${toggleRow('allowAnonymous', s.allowAnonymous, 'Permitir sugestões anônimas', 'Adiciona um botão para enviar sem exibir o autor.')}
        ${toggleRow('dmOnDecision', s.dmOnDecision, 'Avisar o autor por DM', 'Informa quando a sugestão for aprovada ou recusada.')}
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>
      <div class="card"><div class="card-head"><div><h3>Painel de sugestões</h3><p>Mensagem com botão que abre o formulário de sugestão.</p></div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${s.panelMessageId ? 'Atualizar painel' : 'Publicar painel'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Canal do painel</label><div id="panelChannel"></div></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Emoji do botão</label><input class="input" id="buttonEmoji" maxlength="64" value="${s.buttonEmoji}"></div>
      </div><div id="editor"></div></div></div>`);
    const pick = {
      channel: mount(body, '#channel', await channelPicker(ctx, s.channel)),
      reviewerRoles: mount(body, '#reviewerRoles', await rolePicker(ctx, s.reviewerRoles)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
    };
    const editor = await editorFor(ctx, s.panel, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn primary">${$('#buttonEmoji', body)?.value || ''} ${$('#buttonLabel', body)?.value || 'Enviar sugestão'}</span>${$('[name=allowAnonymous]', body)?.checked ? html`<span class="dc-btn">🕶️ Enviar anonimamente</span>` : ''}</div>`,
    });
    $('#editor', body).appendChild(editor.el);
    $$('#buttonLabel, #buttonEmoji, [name=allowAnonymous]', body).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue()])),
      panel: editor.getValue(),
      buttonLabel: $('#buttonLabel', body).value.trim() || 'Enviar sugestão',
      buttonEmoji: $('#buttonEmoji', body).value.trim(),
      ...Object.fromEntries($$('.toggle-row input', body).map((i) => [i.name, i.checked])),
    });
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('suggestions', collect()), { success: 'Configurações salvas' }));
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Selecione o canal do painel');
      if (!pick.channel.getValue()) return notify.warning('Selecione o canal de sugestões');
      if (!(await withLoading(btn, () => ctx.saveSettings('suggestions', collect())))) return;
      await withLoading(btn, () => ctx.api.post(`${ctx.base}/suggestions/publish`), { success: 'Painel publicado no Discord' });
    });
  }

  const views = { list: listView, settings: settingsView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'list', label: 'Sugestões' }, { id: 'settings', label: 'Painel e configurações' }], 'list', show));
  await show('list');
}
