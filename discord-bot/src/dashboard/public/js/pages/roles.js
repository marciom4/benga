import { html, ic, $, $$, notify, withLoading, modal, confirmDialog, fmtDate, fmtRelative, emptyState } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, moduleDisabledNotice, memberSearch } from '../components/common.js';

const STYLE_CLASS = { Primary: 'primary', Secondary: '', Success: 'success', Danger: 'danger' };
const STYLE_LABEL = { Primary: 'Azul', Secondary: 'Cinza', Success: 'Verde', Danger: 'Vermelho' };
const TYPES = { buttons: 'Botões', select: 'Menu de seleção', reactions: 'Reações' };
const MODES = {
  toggle: ['Alternar', 'Clicar adiciona; clicar de novo remove.'],
  unique: ['Único', 'O membro só pode ter um cargo deste painel.'],
  add: ['Somente adicionar', 'Os cargos nunca são removidos pelo painel.'],
  remove: ['Somente remover', 'O painel apenas remove cargos.'],
};

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Cargos', 'Cargos automáticos, painéis de cargos por botão/reação e cargos temporários.')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function autoView() {
    const s = await ctx.settings('autoroles');
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'autoroles', 'Cargos automáticos')}
      <div class="card"><div class="card-head"><div><h3>Cargos automáticos</h3><p>Atribuídos automaticamente quando alguém entra no servidor.</p></div></div><div class="card-body">
        <div class="form-grid">
          <div class="field"><label>Cargos para membros</label><div id="human"></div></div>
          <div class="field"><label>Cargos para bots</label><div id="bots"></div></div>
        </div>
        <div class="callout info" style="margin-top:14px">${ic('bot')} O cargo do bot precisa estar acima dos cargos que ele atribui (Configurações do servidor → Cargos). Cargos acima do bot aparecem desabilitados.</div>
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const human = mount(body, '#human', await rolePicker(ctx, s.humanRoles, { manageableOnly: true }));
    const bots = mount(body, '#bots', await rolePicker(ctx, s.botRoles, { manageableOnly: true }));
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('autoroles', { humanRoles: human.getValue(), botRoles: bots.getValue() }), { success: 'Cargos automáticos salvos' }));
  }

  async function panelsView() {
    const [panels, roles, channels] = await Promise.all([ctx.api.get(`${ctx.base}/role-panels`), ctx.roles(), ctx.channels()]);
    const roleName = (id) => roles.find((r) => r.id === id)?.name || 'cargo removido';
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'rolePanels', 'Cargos por botão/reação')}
      <div class="toolbar"><button class="btn btn-primary" id="new">${ic('plus')} Novo painel</button></div>
      ${panels.length ? html`<div class="grid grid-2">${panels.map((p) => html`<div class="card"><div class="card-head"><div><h3>${p.name}</h3>
          <p>${TYPES[p.type]} · ${MODES[p.mode][0]} · ${p.channel_id ? `#${channels.find((c) => c.id === p.channel_id)?.name || 'canal removido'}` : 'sem canal'}</p></div>
          ${p.message_id ? html`<span class="badge success">Publicado</span>` : html`<span class="badge warning">Não publicado</span>`}</div>
        <div class="card-body"><div style="display:flex;flex-wrap:wrap;gap:6px">${p.roles.map((r) => html`<span class="chip">${r.emoji || ''} ${r.label || roleName(r.role_id)}</span>`)}</div></div>
        <div class="modal-foot"><button class="btn btn-danger btn-sm" data-del="${p.id}">${ic('trash')}</button><button class="btn btn-ghost btn-sm" data-edit="${p.id}">${ic('edit')} Editar</button>
          <button class="btn btn-primary btn-sm" data-publish="${p.id}">${ic('send')} ${p.message_id ? 'Atualizar no Discord' : 'Publicar'}</button></div></div>`)}</div>`
        : html`<div class="card">${emptyState('Nenhum painel de cargos criado.', 'tag')}</div>`}`);
    $('#new', body).addEventListener('click', () => panelModal());
    body.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const panel = panels.find((p) => p.id === Number(b.dataset.edit || b.dataset.del || b.dataset.publish));
      if (!panel) return;
      if (b.dataset.edit) panelModal(panel);
      if (b.dataset.publish) {
        if (!panel.channel_id) return notify.warning('Defina o canal do painel antes de publicar');
        if (await withLoading(b, () => ctx.api.post(`${ctx.base}/role-panels/${panel.id}/publish`), { success: 'Painel publicado no Discord' })) panelsView();
      }
      if (b.dataset.del && await confirmDialog({ title: 'Excluir painel', message: `Excluir "${panel.name}"? A mensagem publicada também será apagada.`, confirmLabel: 'Excluir', danger: true })) {
        await withLoading(b, () => ctx.api.del(`${ctx.base}/role-panels/${panel.id}`), { success: 'Painel excluído' });
        panelsView();
      }
    };
  }

  async function panelModal(panel) {
    const roles = await ctx.roles();
    let items = panel ? panel.roles.map((r) => ({ ...r })) : [];
    let m = null;
    const type = () => (m && $('#type', m.root)?.value) || panel?.type || 'buttons';

    const syncItems = () => {
      if (!m) return;
      items = $$('[data-item]', m.root).map((row) => ({
        role_id: row.dataset.role,
        label: $('[name=label]', row).value.trim() || undefined,
        emoji: $('[name=emoji]', row).value.trim() || undefined,
        description: $('[name=description]', row).value.trim() || undefined,
        style: $('[name=style]', row).value,
      }));
    };
    const roleName = (id) => roles.find((r) => r.id === id)?.name || 'cargo removido';
    const renderItems = () => {
      const list = $('#items', m.root);
      list.innerHTML = String(items.length ? html`${items.map((it, i) => html`<div class="embed-block" data-item="${i}" data-role="${it.role_id}" style="padding:12px">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><span class="chip">@${roleName(it.role_id)}</span><span class="spacer"></span><button type="button" class="btn btn-danger btn-xs" data-rm="${i}">${ic('trash')}</button></div>
          <div class="form-grid">
            <div class="field"><label>Rótulo</label><input class="input" name="label" maxlength="80" value="${it.label || ''}" placeholder="${roleName(it.role_id)}"></div>
            <div class="field"><label>Emoji ${type() === 'reactions' ? '(obrigatório)' : ''}</label><input class="input" name="emoji" maxlength="64" value="${it.emoji || ''}" placeholder="🎮 ou <:nome:id>"></div>
            <div class="field"><label>Descrição (menu)</label><input class="input" name="description" maxlength="100" value="${it.description || ''}"></div>
            <div class="field"><label>Cor do botão</label><select class="select" name="style">${Object.entries(STYLE_LABEL).map(([k, l]) => html`<option value="${k}" ${(it.style || 'Secondary') === k ? 'selected' : ''}>${l}</option>`)}</select></div>
          </div></div>`)}` : emptyState('Adicione cargos ao painel.', 'tag'));
      editor.refreshPreview();
    };

    const editor = await editorFor(ctx, panel?.message || { content: '', embeds: [{ title: '🎭 Escolha os seus cargos', description: 'Personalize o seu perfil no servidor.\n\n> ➕ Clique para receber um cargo\n> ➖ Clique de novo para tirar\n\n-# Você pode mudar quando quiser.', color: '#22c55e', fields: [] }], buttons: [] }, {
      showButtons: false,
      extraPreview: () => {
        if (!m) return '';
        syncItems();
        const t = type();
        if (t === 'select') return html`<div class="dc-select">${$('#placeholder', m.root)?.value || 'Selecione seus cargos'}</div>`;
        if (t === 'reactions') return html`<div class="dc-buttons">${items.map((it) => html`<span class="chip">${it.emoji || '❔'} 1</span>`)}</div>`;
        return html`<div class="dc-buttons">${items.map((it) => html`<span class="dc-btn ${STYLE_CLASS[it.style || 'Secondary']}">${it.emoji || ''} ${it.label || roleName(it.role_id)}</span>`)}</div>`;
      },
    });

    m = modal({
      title: panel ? `Editar painel: ${panel.name}` : 'Novo painel de cargos',
      size: 'xl',
      body: html`<div class="form-grid" style="margin-bottom:18px">
          <div class="field"><label>Nome interno</label><input class="input" id="name" maxlength="60" value="${panel?.name || ''}" placeholder="Ex: Cargos de jogos"></div>
          <div class="field"><label>Canal</label><div id="channel"></div></div>
          <div class="field"><label>Tipo</label><select class="select" id="type">${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}" ${type() === k ? 'selected' : ''}>${l}</option>`)}</select></div>
          <div class="field"><label>Modo</label><select class="select" id="mode">${Object.entries(MODES).map(([k, [l, d]]) => html`<option value="${k}" title="${d}" ${(panel?.mode || 'toggle') === k ? 'selected' : ''}>${l} — ${d}</option>`)}</select></div>
        </div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Cargos do painel</h3><p>Até 25 cargos.</p></div><div id="add-role" style="min-width:260px"></div></div><div class="card-body editor-panel" id="items"></div></div>
        <div id="editor"></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Salvar painel', class: 'btn-primary',
        onClick: async ({ button, close }) => {
          syncItems();
          const data = { id: panel?.id, name: $('#name', m.root).value.trim(), channel_id: channel.getValue(), type: type(), mode: $('#mode', m.root).value, message: editor.getValue(), roles: items };
          if (!data.name) return notify.warning('Informe um nome para o painel');
          if (!data.roles.length) return notify.warning('Adicione pelo menos um cargo');
          if (data.type === 'reactions' && data.roles.some((r) => !r.emoji)) return notify.warning('Painéis por reação exigem um emoji para cada cargo');
          const saved = await withLoading(button, () => ctx.api.post(`${ctx.base}/role-panels`, data), { success: 'Painel salvo. Clique em "Publicar" para enviá-lo ao Discord.' });
          if (saved) { close(); panelsView(); }
          return null;
        },
      }],
    });
    const channel = mount(m.root, '#channel', await channelPicker(ctx, panel?.channel_id));
    const adder = await rolePicker(ctx, null, {
      multiple: false, manageableOnly: true, placeholder: 'Adicionar cargo…',
      onChange: (id) => {
        if (!id) return;
        syncItems();
        if (items.some((it) => it.role_id === id)) notify.warning('Este cargo já está no painel');
        else if (items.length >= 25) notify.warning('Máximo de 25 cargos');
        else items.push({ role_id: id, style: 'Secondary' });
        adder.setValue(null);
        renderItems();
      },
    });
    $('#add-role', m.root).appendChild(adder.el);
    $('#editor', m.root).appendChild(editor.el);
    const itemsEl = $('#items', m.root);
    itemsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rm]');
      if (!b) return;
      syncItems();
      items.splice(Number(b.dataset.rm), 1);
      renderItems();
    });
    itemsEl.addEventListener('input', () => editor.refreshPreview());
    $('#type', m.root).addEventListener('change', () => { syncItems(); renderItems(); });
    renderItems();
  }

  async function tempView() {
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'tempRoles', 'Cargos temporários')}<div class="grid grid-2" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)">
      <div class="card"><div class="card-head"><div><h3>Dar cargo temporário</h3><p>O cargo é removido automaticamente ao expirar.</p></div></div><div class="card-body">
        <div class="field" style="margin-bottom:12px"><label>Membro</label><div id="member"></div></div>
        <div class="field" style="margin-bottom:12px"><label>Cargo</label><div id="role"></div></div>
        <div class="field"><label>Duração</label><input class="input" id="duration" placeholder="Ex: 30m, 12h, 7d"></div>
      </div><div class="modal-foot"><button class="btn btn-primary" id="give">${ic('plus')} Atribuir</button></div></div>
      <div class="card"><div class="card-head"><div><h3>Cargos temporários ativos</h3></div></div><div class="card-body" id="list"></div></div></div>`);
    const member = memberSearch(ctx);
    $('#member', body).replaceWith(member.el);
    const role = mount(body, '#role', await rolePicker(ctx, null, { multiple: false, manageableOnly: true, placeholder: 'Selecione um cargo' }));
    const list = $('#list', body);
    const load = async () => {
      const rows = await ctx.api.get(`${ctx.base}/temp-roles`);
      list.innerHTML = String(rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Usuário</th><th>Cargo</th><th>Expira</th><th>Atribuído</th><th></th></tr></thead><tbody>
        ${rows.map((r) => html`<tr><td><strong>${r.user_tag || r.user_id}</strong><div class="subtle small">${r.user_id}</div></td><td><span class="chip">@${r.role_name || r.role_id}</span></td>
          <td title="${fmtDate(r.expires_at)}">${fmtRelative(r.expires_at)}</td><td>${fmtDate(r.created_at)}</td>
          <td class="actions"><button class="btn btn-danger btn-xs" data-remove="${r.id}">Remover agora</button></td></tr>`)}
      </tbody></table></div>` : emptyState('Nenhum cargo temporário ativo.', 'clock'));
    };
    list.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-remove]');
      if (!b || !(await confirmDialog({ title: 'Remover cargo temporário', message: 'O cargo será removido do membro agora.', confirmLabel: 'Remover', danger: true }))) return;
      await withLoading(b, () => ctx.api.del(`${ctx.base}/temp-roles/${b.dataset.remove}`), { success: 'Cargo removido' });
      load();
    });
    $('#give', body).addEventListener('click', async (e) => {
      const data = { user_id: member.getValue(), role_id: role.getValue(), duration: $('#duration', body).value.trim() };
      if (!data.user_id) return notify.warning('Selecione um membro');
      if (!data.role_id) return notify.warning('Selecione um cargo');
      if (!data.duration) return notify.warning('Informe a duração');
      if (await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/temp-roles`, data), { success: 'Cargo temporário atribuído' })) {
        member.clear();
        $('#duration', body).value = '';
        load();
      }
      return null;
    });
    ctx.on('temprole:changed', () => { if (list.isConnected) load(); });
    await load();
  }

  const views = { panels: panelsView, auto: autoView, temp: tempView };
  const show = (id) => { body.onclick = null; return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'panels', label: 'Painéis de cargos' }, { id: 'auto', label: 'Cargos automáticos' }, { id: 'temp', label: 'Cargos temporários' }], 'panels', show));
  await show('panels');
}
