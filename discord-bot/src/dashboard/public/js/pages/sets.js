import { html, ic, $, $$, notify, withLoading, modal, confirmDialog, promptDialog, fmtDate, fmtRelative, fmtNumber, pager, emptyState, statusBadge, debounce, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, moduleDisabledNotice } from '../components/common.js';
import { createQuestionsEditor } from '../components/questions.js';
import { qs } from '../api.js';

const STYLE_CLASS = { Primary: 'primary', Secondary: '', Success: 'success', Danger: 'danger' };
const STYLE_LABEL = { Primary: 'Azul', Secondary: 'Cinza', Success: 'Verde', Danger: 'Vermelho' };
const NICK_MAX = 32;

const DEFAULT_SETUP = {
  options: [], rename: true, nickname_format: '{tag} | {nome}', name_label: 'Nome', name_max: 24,
  id_enabled: true, id_label: 'ID', id_numeric: true, role_label: 'Cargo',
  recruiter_enabled: true, recruiter_required: true, recruiter_label: 'Quem te recrutou?', remove_other_options: true,
};

const NEW_SET = {
  kind: 'set', name: 'Set', mode: 'approval', questions: [],
  button: { label: 'Fazer meu set', emoji: '📋', style: 'Success' },
  message: { content: '', embeds: [{ title: '📋 Faça o seu set', description: 'Entrou para a equipe? Faça o seu set.\n\n> 📝 Clique no botão abaixo\n> 🪪 Informe **nome**, **ID**, **cargo** e **quem te recrutou**\n> ✅ Aprovado, você recebe o cargo e o apelido certo\n\n-# Exemplo de apelido: PRO | Seu Nome', color: '#22c55e', fields: [] }], buttons: [] },
  reviewer_roles: [], approved_roles: [], removed_roles: [], mention_reviewers: true, dm_result: true, cooldown_minutes: 0, enabled: true,
};

const fieldCount = (s) => 2 + (s.id_enabled ? 1 : 0) + (s.recruiter_enabled ? 1 : 0);

/** Same rules as the bot (src/systems/set.js), for the live preview. */
function buildNickname(format, { tag, name, id }) {
  const fill = (n) => String(format || DEFAULT_SETUP.nickname_format)
    .replace(/\{tag\}/gi, tag || '').replace(/\{(nome|name)\}/gi, n).replace(/\{id\}/gi, id || '')
    .replace(/\[\s*\]|\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/^[\s|•·:\-–—/]+|[\s|•·:\-–—/]+$/g, '').trim();
  let nick = fill(name);
  if (nick.length > NICK_MAX) nick = fill(name.slice(0, Math.max(1, name.length - (nick.length - NICK_MAX))).trim());
  return nick.slice(0, NICK_MAX);
}

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${fmtNumber(value)}</div></div>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Set', 'O membro informa nome, ID, cargo e quem o recrutou. Quando a equipe aprova, o bot dá o cargo e muda o apelido, por exemplo "PRO | Nome".')}
    ${moduleDisabledNotice(ctx, 'forms', 'Formulários')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const roleName = async (id) => (await ctx.roles()).find((r) => r.id === id)?.name;

  // ───────────── Requests ─────────────
  async function requestsView() {
    let status = 'pending';
    let search = '';
    body.innerHTML = String(html`<div class="grid grid-4" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="status" style="width:auto"><option value="pending">Aguardando aprovação</option><option value="approved">Aprovados</option><option value="rejected">Reprovados</option><option value="">Todos</option></select>
        <input class="input" id="search" placeholder="Buscar por nome, ID ou usuário" style="width:260px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);

    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/form-responses${qs({ page, kind: 'set', status, search })}`);
      const c = data.counts || {};
      $('#counts', body).innerHTML = String(html`${statCard('Total', c.total, 'idcard')}${statCard('Aguardando', c.pending, 'clock', 'warning')}${statCard('Aprovados', c.approved, 'check', 'success')}${statCard('Reprovados', c.rejected, 'x', 'danger')}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState(status === 'pending' ? 'Nenhum set aguardando aprovação.' : 'Nenhum set encontrado.', 'idcard')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Nome</th><th>ID</th><th>Cargo</th><th>Recrutado por</th><th>Status</th><th>Enviado</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => { const s = r.meta?.set || {}; return html`<tr><td>${r.id}</td>
          <td><strong>${r.user_tag || r.user_id}</strong><div class="subtle small">${r.user_id}</div></td>
          <td>${s.name || '—'}${s.nickname ? html`<div class="subtle small mono">${s.nickname}</div>` : ''}</td>
          <td class="mono">${s.game_id || '—'}</td><td>${s.option_label || '—'}</td><td>${s.recruiter_tag ? `@${s.recruiter_tag}` : '—'}</td>
          <td>${statusBadge(r.status)}</td><td title="${fmtDate(r.created_at)}">${fmtRelative(r.created_at)}</td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${r.id}">${ic('eye')} ${r.status === 'pending' ? 'Analisar' : 'Ver'}</button></td></tr>`; })}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = (e) => {
        const b = e.target.closest('[data-view]');
        if (b) openRequest(data.rows.find((r) => r.id === Number(b.dataset.view)), () => load(data.page));
      };
    };
    $('#status', body).addEventListener('change', (e) => { status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('form:new', () => load());
    ctx.on('form:updated', () => load());
    await load();
  }

  async function openRequest(r, reload) {
    const s = r.meta?.set || {};
    const pending = r.status === 'pending';
    const role = s.role_id ? await roleName(s.role_id) : null;
    const decide = async (status, button, close) => {
      let reason = null;
      if (status === 'rejected') {
        reason = await promptDialog({ title: 'Reprovar set', label: 'Motivo (enviado ao membro, se o aviso por DM estiver ativo)', danger: true, confirmLabel: 'Reprovar' });
        if (reason === null) return;
      }
      const res = await withLoading(button, () => ctx.api.post(`${ctx.base}/form-responses/${r.id}/decision`, { status, reason: reason || undefined }), { success: status === 'approved' ? 'Set aprovado' : 'Set reprovado' });
      if (res) {
        if (res.warnings?.length) notify.warning('Aprovado com avisos', res.warnings.join(' • '));
        close();
        reload();
      }
    };
    const extra = r.answers.slice(s.fixed ?? r.answers.length);
    modal({
      title: `Set #${r.id} — ${r.user_tag || r.user_id}`,
      size: 'lg',
      body: html`<div class="kv" style="margin-bottom:16px">
          <div><span>Membro</span>${r.user_tag || '—'} (${r.user_id})</div>
          <div><span>Nome</span>${s.name || '—'}</div>
          ${s.game_id ? html`<div><span>ID</span><span class="mono">${s.game_id}</span></div>` : ''}
          <div><span>Cargo</span>${s.option_label || '—'}${role ? ` (@${role})` : s.role_id ? ' (cargo removido)' : ''}</div>
          <div><span>Recrutado por</span>${s.recruiter_tag ? `@${s.recruiter_tag} (${s.recruiter_id})` : '—'}</div>
          ${s.nickname ? html`<div><span>${pending ? 'Apelido ao aprovar' : 'Apelido'}</span><span class="mono">${s.nickname}</span></div>` : ''}
          <div><span>Status</span>${statusBadge(r.status)}</div>
          <div><span>Enviado em</span>${fmtDate(r.created_at)}</div>
          ${r.reviewer_tag ? html`<div><span>Analisado por</span>${r.reviewer_tag} — ${fmtDate(r.reviewed_at)}</div>` : ''}
          ${r.reason ? html`<div><span>Motivo</span>${r.reason}</div>` : ''}</div>
        ${extra.length ? html`<div class="answers">${extra.map((a) => html`<div class="answer"><div class="subtle small">${a.question}</div><div style="white-space:pre-wrap">${a.answer}</div></div>`)}</div>` : ''}`,
      actions: pending ? [
        { label: 'Fechar' },
        { label: 'Reprovar', class: 'btn-danger', onClick: ({ button, close }) => decide('rejected', button, close) },
        { label: 'Aprovar', class: 'btn-success', onClick: ({ button, close }) => decide('approved', button, close) },
      ] : [{ label: 'Fechar' }],
    });
  }

  // ───────────── Set panels ─────────────
  async function setsView() {
    const [list, channels] = await Promise.all([ctx.api.get(`${ctx.base}/forms?kind=set`), ctx.channels()]);
    const channelName = (id) => (id ? `#${channels.find((c) => c.id === id)?.name || 'canal removido'}` : 'sem canal');
    body.innerHTML = String(html`<div class="toolbar"><button class="btn btn-primary" id="new">${ic('plus')} Novo set</button></div>
      ${list.length ? html`<div class="grid grid-2">${list.map((f) => { const s = { ...DEFAULT_SETUP, ...f.setup }; return html`<div class="card"><div class="card-head"><div><h3>${f.name}</h3>
          <p>Mensagem em ${channelName(f.channel_id)} · pedidos em ${channelName(f.review_channel_id)}</p></div>
          ${!f.enabled ? html`<span class="badge">Fechado</span>` : f.message_id ? html`<span class="badge success">Publicado</span>` : html`<span class="badge warning">Não publicado</span>`}</div>
        <div class="card-body"><div class="kv">
          <div><span>Cargos</span>${s.options.map((o) => (o.tag ? `${o.label} (${o.tag})` : o.label)).join(', ') || '—'}</div>
          <div><span>Apelido</span>${s.rename ? html`<span class="mono">${buildNickname(s.nickname_format, { tag: s.options[0]?.tag || 'TAG', name: 'Nome', id: '123' })}</span>` : 'não muda'}</div>
          <div><span>Pedidos</span>${fmtNumber(f.response_count)}</div>
          <div><span>Aguardando aprovação</span>${f.pending_count ? html`<strong>${fmtNumber(f.pending_count)}</strong>` : '0'}</div></div></div>
        <div class="modal-foot"><button class="btn btn-danger btn-sm" data-del="${f.id}" title="Excluir">${ic('trash')}</button><button class="btn btn-ghost btn-sm" data-edit="${f.id}">${ic('edit')} Editar</button>
          <button class="btn btn-primary btn-sm" data-publish="${f.id}">${ic('send')} ${f.message_id ? 'Atualizar no Discord' : 'Publicar'}</button></div></div>`; })}</div>`
        : html`<div class="card">${emptyState('Nenhum set criado ainda. Clique em "Novo set", cadastre os cargos com a tag de cada um e publique a mensagem no Discord.', 'idcard')}</div>`}`);
    $('#new', body).addEventListener('click', () => setModal());
    body.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const f = list.find((x) => x.id === Number(b.dataset.edit || b.dataset.del || b.dataset.publish));
      if (!f) return;
      if (b.dataset.edit) setModal(f);
      if (b.dataset.publish) {
        if (await withLoading(b, () => ctx.api.post(`${ctx.base}/forms/${f.id}/publish`), { success: 'Set publicado no Discord' })) setsView();
      }
      if (b.dataset.del && await confirmDialog({ title: 'Excluir set', message: `Excluir "${f.name}"? A mensagem publicada no Discord será apagada. Os pedidos já recebidos continuam na aba Pedidos.`, confirmLabel: 'Excluir', danger: true })) {
        await withLoading(b, () => ctx.api.del(`${ctx.base}/forms/${f.id}`), { success: 'Set excluído' });
        setsView();
      }
    };
  }

  async function setModal(form) {
    const f = form ? structuredClone(form) : structuredClone(NEW_SET);
    f.setup = { ...DEFAULT_SETUP, ...(f.setup || {}) };
    if (!f.setup.options.length) f.setup.options = [{ label: '', tag: '', role_id: '', emoji: '', description: '' }];
    const roles = await ctx.roles();
    let opts = f.setup.options.map((o) => ({ label: o.label || '', tag: o.tag || '', role_id: o.role_id || '', emoji: o.emoji || '', description: o.description || '' }));
    let m = null;
    const val = (id) => (m ? $(`#${id}`, m.root)?.value : undefined);
    const checked = (name) => $(`[name=${name}]`, m.root)?.checked;
    const editor = await editorFor(ctx, f.message, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn ${STYLE_CLASS[val('btnStyle') || f.button.style || 'Primary']}">${val('btnEmoji') ?? f.button.emoji ?? ''} ${val('btnLabel') || f.button.label || 'Fazer meu set'}</span></div>`,
    });
    const questions = createQuestionsEditor(f.questions, { max: 3 });
    const roleSelect = (value) => html`<select class="select" name="role"><option value="">Selecione o cargo</option>${roles.map((r) => html`<option value="${r.id}" ${r.id === value ? 'selected' : ''} ${r.manageable ? '' : 'disabled'}>@${r.name}${r.manageable ? '' : ' (acima do bot)'}</option>`)}</select>`;

    m = modal({
      title: form ? `Editar set: ${form.name}` : 'Novo set',
      size: 'xl',
      body: html`<div class="form-grid" style="margin-bottom:18px">
          <div class="field"><label>Nome do set</label><input class="input" id="name" maxlength="60" value="${f.name}" placeholder="Ex: Set Jornal"><span class="help">Aparece para a equipe e no topo da janela.</span></div>
          <div class="field"><label>Título da janela</label><input class="input" id="modalTitle" maxlength="45" value="${f.modal_title || ''}" placeholder="Igual ao nome do set"></div>
          <div class="field"><label>Canal da mensagem (onde os membros clicam)</label><div id="channel"></div></div>
          <div class="field"><label>Canal da equipe (onde os pedidos chegam)</label><div id="reviewChannel"></div></div>
          <div class="field full"><label>Cargos da equipe</label><div id="reviewerRoles"></div><span class="help">Podem aprovar ou reprovar os pedidos e são mencionados quando chega um. Quem tem "Gerenciar servidor" sempre pode.</span></div>
        </div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Cargos do set</h3><p>O membro escolhe um destes na janela. A tag vai no apelido. O cargo do bot precisa estar acima destes cargos.</p></div></div>
          <div class="card-body"><div id="opts" class="editor-panel" style="gap:10px"></div></div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Apelido</h3></div></div><div class="card-body">
          ${toggleRow('rename', f.setup.rename, 'Mudar o apelido ao aprovar', 'O bot precisa da permissão "Gerenciar apelidos" e de um cargo acima do membro. O dono do servidor nunca pode ser renomeado por bots.')}
          <div id="renameFields" style="margin-top:12px"><div class="form-grid">
            <div class="field"><label>Formato do apelido</label><input class="input mono" id="nickFormat" maxlength="64" value="${f.setup.nickname_format}"><span class="help">Use {tag}, {nome} e {id}. Ex.: "{tag} | {nome}" ou "[{tag}] {nome} | {id}". Máximo de 32 caracteres no Discord; se passar, o nome é encurtado.</span></div>
            <div class="field"><label>Exemplo</label><div class="nick-preview" id="nickPreview"></div></div>
          </div></div>
        </div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Campos da janela</h3><p>O Discord permite 5 campos por janela. Nome e cargo são obrigatórios.</p></div></div><div class="card-body">
          <div class="form-grid" style="margin-bottom:12px">
            <div class="field"><label>Texto do campo de nome</label><input class="input" id="nameLabel" maxlength="45" value="${f.setup.name_label}"></div>
            <div class="field"><label>Tamanho máximo do nome</label><input class="input" type="number" id="nameMax" min="2" max="32" value="${f.setup.name_max}"></div>
            <div class="field"><label>Texto do campo de cargo</label><input class="input" id="roleLabel" maxlength="45" value="${f.setup.role_label}"></div>
          </div>
          ${toggleRow('id_enabled', f.setup.id_enabled, 'Pedir o ID', 'Por exemplo, o ID ou passaporte no jogo. Pode entrar no apelido com {id}.')}
          <div id="idFields" class="form-grid" style="margin:10px 0 12px">
            <div class="field"><label>Texto do campo de ID</label><input class="input" id="idLabel" maxlength="45" value="${f.setup.id_label}"></div>
            <div class="field"><label>&nbsp;</label>${toggleRow('id_numeric', f.setup.id_numeric, 'Só números', '')}</div>
          </div>
          ${toggleRow('recruiter_enabled', f.setup.recruiter_enabled, 'Perguntar quem recrutou', 'O membro escolhe a pessoa numa lista de membros do servidor. Aparece na aba Recrutadores.')}
          <div id="recFields" class="form-grid" style="margin-top:10px">
            <div class="field"><label>Texto do campo</label><input class="input" id="recLabel" maxlength="45" value="${f.setup.recruiter_label}"></div>
            <div class="field"><label>&nbsp;</label>${toggleRow('recruiter_required', f.setup.recruiter_required, 'Obrigatório', '')}</div>
          </div>
        </div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Perguntas extras</h3><p id="extraHelp"></p></div></div><div class="card-body" id="questions"></div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Ao aprovar</h3><p>Além do cargo escolhido. O cargo do bot precisa estar acima destes cargos.</p></div></div><div class="card-body">
          <div class="form-grid" style="margin-bottom:12px">
            <div class="field"><label>Dar também estes cargos</label><div id="approvedRoles"></div><span class="help">Ex.: Membro.</span></div>
            <div class="field"><label>Remover estes cargos</label><div id="removedRoles"></div><span class="help">Ex.: Visitante.</span></div>
          </div>
          ${toggleRow('remove_other_options', f.setup.remove_other_options, 'Trocar de cargo', 'Ao aprovar, remove os outros cargos deste set que o membro já tiver (útil quando alguém muda de função).')}
        </div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Opções</h3></div></div><div class="card-body">
          <div class="form-grid" style="margin-bottom:12px">
            <div class="field"><label>Esperar antes de pedir de novo (minutos)</label><input class="input" type="number" id="cooldown" min="0" max="525600" value="${f.cooldown_minutes}"><span class="help">0 = sem espera. Ninguém envia outro pedido enquanto o anterior aguarda análise.</span></div>
          </div>
          ${toggleRow('enabled', f.enabled, 'Aceitando pedidos', 'Desative para fechar o set sem apagar a mensagem.')}
          ${toggleRow('mention_reviewers', f.mention_reviewers, 'Mencionar os cargos da equipe', 'Cada novo pedido notifica os cargos da equipe.')}
          ${toggleRow('dm_result', f.dm_result, 'Avisar o membro por DM', 'Envia o resultado: o cargo e o novo apelido, ou o motivo da recusa.')}
        </div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Botão</h3></div></div><div class="card-body"><div class="form-grid">
          <div class="field"><label>Texto</label><input class="input" id="btnLabel" maxlength="80" value="${f.button.label}"></div>
          <div class="field"><label>Emoji</label><input class="input" id="btnEmoji" maxlength="64" value="${f.button.emoji || ''}" placeholder="📋 ou <:nome:id>"></div>
          <div class="field"><label>Cor</label><select class="select" id="btnStyle">${Object.entries(STYLE_LABEL).map(([k, l]) => html`<option value="${k}" ${(f.button.style || 'Primary') === k ? 'selected' : ''}>${l}</option>`)}</select></div>
        </div></div></div>
        <div id="editor"></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Salvar set', class: 'btn-primary',
        onClick: async ({ button, close }) => {
          syncOpts();
          const setup = {
            options: opts.filter((o) => o.label.trim() || o.role_id).map((o) => ({ label: o.label.trim(), tag: o.tag.trim(), role_id: o.role_id, emoji: o.emoji.trim(), description: o.description.trim() })),
            rename: checked('rename'),
            nickname_format: val('nickFormat').trim() || DEFAULT_SETUP.nickname_format,
            name_label: val('nameLabel').trim() || 'Nome',
            name_max: Math.min(32, Math.max(2, Number(val('nameMax')) || 24)),
            id_enabled: checked('id_enabled'),
            id_label: val('idLabel').trim() || 'ID',
            id_numeric: checked('id_numeric'),
            role_label: val('roleLabel').trim() || 'Cargo',
            recruiter_enabled: checked('recruiter_enabled'),
            recruiter_required: checked('recruiter_required'),
            recruiter_label: val('recLabel').trim() || 'Quem te recrutou?',
            remove_other_options: checked('remove_other_options'),
          };
          const qList = questions.getValue();
          const data = {
            id: form?.id,
            kind: 'set',
            name: val('name').trim(),
            mode: 'approval',
            channel_id: pick.channel.getValue(),
            review_channel_id: pick.reviewChannel.getValue(),
            reviewer_roles: pick.reviewerRoles.getValue(),
            approved_roles: pick.approvedRoles.getValue(),
            removed_roles: pick.removedRoles.getValue(),
            questions: qList,
            cooldown_minutes: Number(val('cooldown')) || 0,
            modal_title: val('modalTitle').trim(),
            button: { label: val('btnLabel').trim() || 'Fazer meu set', emoji: val('btnEmoji').trim(), style: val('btnStyle') },
            message: editor.getValue(),
            enabled: checked('enabled'),
            mention_reviewers: checked('mention_reviewers'),
            dm_result: checked('dm_result'),
            setup,
          };
          if (!data.name) return notify.warning('Informe o nome do set');
          if (!data.review_channel_id) return notify.warning('Escolha o canal da equipe, onde os pedidos vão chegar');
          if (!setup.options.length) return notify.warning('Adicione pelo menos um cargo ao set');
          const incomplete = setup.options.find((o) => !o.label || !o.role_id);
          if (incomplete) return notify.warning('Cada cargo do set precisa de um nome e de um cargo do Discord');
          if (setup.rename && !setup.nickname_format.includes('{nome}')) return notify.warning('O formato do apelido precisa ter {nome}');
          if (fieldCount(setup) + qList.length > 5) return notify.warning(`Cabem no máximo ${5 - fieldCount(setup)} perguntas extras com os campos escolhidos`);
          const saved = await withLoading(button, () => ctx.api.post(`${ctx.base}/forms`, data), { success: 'Set salvo. Clique em "Publicar" para enviá-lo ao Discord.' });
          if (saved) { close(); setsView(); }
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
    };
    $('#questions', m.root).appendChild(questions.el);
    $('#editor', m.root).appendChild(editor.el);

    // Role options of the set.
    const optsBox = $('#opts', m.root);
    function syncOpts() {
      $$('[data-o]', optsBox).forEach((row) => {
        const i = Number(row.dataset.o);
        opts[i] = { label: $('[name=label]', row).value, tag: $('[name=tag]', row).value, role_id: $('[name=role]', row).value, emoji: $('[name=emoji]', row).value, description: $('[name=description]', row).value };
      });
    }
    function renderOpts() {
      optsBox.innerHTML = String(html`${opts.map((o, i) => html`<div class="embed-block" data-o="${i}" style="padding:12px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><span class="badge primary">${i + 1}</span><strong class="truncate" style="flex:1">${o.label || 'Novo cargo'}</strong>
          <span class="subtle small mono" data-nick></span>
          <button type="button" class="btn btn-ghost btn-xs" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="btn btn-ghost btn-xs" data-act="down" data-i="${i}" ${i === opts.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="btn btn-danger btn-xs" data-act="del" data-i="${i}" ${opts.length === 1 ? 'disabled' : ''}>${ic('trash')}</button></div>
        <div class="form-grid">
          <div class="field"><label>Nome na lista</label><input class="input" name="label" maxlength="80" value="${o.label}" placeholder="Ex: Produtor Jornal"></div>
          <div class="field"><label>Tag no apelido</label><input class="input mono" name="tag" maxlength="12" value="${o.tag}" placeholder="Ex: PRO"></div>
          <div class="field"><label>Cargo do Discord</label>${roleSelect(o.role_id)}</div>
          <div class="field"><label>Emoji (opcional)</label><input class="input" name="emoji" maxlength="64" value="${o.emoji}" placeholder="Nenhum. Cole um emoji ou <:nome:id>"></div>
          <div class="field full"><label>Descrição na lista (opcional)</label><input class="input" name="description" maxlength="100" value="${o.description}" placeholder="Ex: Responsável pelas matérias do jornal"></div>
        </div></div>`)}
        <div class="btn-group"><button type="button" class="btn btn-ghost btn-sm" data-act="add" ${opts.length >= 25 ? 'disabled' : ''}>${ic('plus')} Adicionar cargo</button><span class="subtle small">${opts.length}/25</span></div>`);
      refreshPreview();
    }
    optsBox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      syncOpts();
      const i = Number(b.dataset.i);
      if (b.dataset.act === 'add' && opts.length < 25) opts.push({ label: '', tag: '', role_id: '', emoji: '', description: '' });
      if (b.dataset.act === 'del' && opts.length > 1) opts.splice(i, 1);
      if (b.dataset.act === 'up' && i > 0) [opts[i - 1], opts[i]] = [opts[i], opts[i - 1]];
      if (b.dataset.act === 'down' && i < opts.length - 1) [opts[i + 1], opts[i]] = [opts[i], opts[i + 1]];
      renderOpts();
    });
    optsBox.addEventListener('input', () => { syncOpts(); refreshPreview(); });
    optsBox.addEventListener('change', (e) => {
      // Picking a role fills an empty name with the role's name.
      if (e.target.name !== 'role') return;
      const row = e.target.closest('[data-o]');
      const label = $('[name=label]', row);
      if (!label.value.trim() && e.target.value) label.value = roles.find((r) => r.id === e.target.value)?.name || '';
      syncOpts();
      refreshPreview();
    });

    function refreshPreview() {
      const format = val('nickFormat') || DEFAULT_SETUP.nickname_format;
      const rename = checked('rename');
      const idOn = checked('id_enabled');
      $$('[data-o]', optsBox).forEach((row) => {
        const o = opts[Number(row.dataset.o)];
        $('[data-nick]', row).textContent = rename ? buildNickname(format, { tag: o.tag, name: 'Nome', id: idOn ? '123' : '' }) : '';
        $('strong', row).textContent = o.label || 'Novo cargo';
      });
      const first = opts.find((o) => o.tag) || opts[0] || {};
      const nick = buildNickname(format, { tag: first.tag || 'PRO', name: 'João Silva', id: idOn ? '1234' : '' });
      $('#nickPreview', m.root).innerHTML = String(html`<span class="mono">${nick}</span> <span class="subtle small">(${nick.length}/32)</span>`);
      $('#renameFields', m.root).classList.toggle('hidden', !rename);
      $('#idFields', m.root).classList.toggle('hidden', !idOn);
      $('#recFields', m.root).classList.toggle('hidden', !checked('recruiter_enabled'));
      const free = 5 - fieldCount({ id_enabled: idOn, recruiter_enabled: checked('recruiter_enabled') });
      $('#extraHelp', m.root).textContent = `Opcional. Com os campos escolhidos, cabem até ${free} pergunta(s) extra(s) de texto.`;
    }
    $('#nickFormat', m.root).addEventListener('input', refreshPreview);
    $$('.toggle-row input', m.root).forEach((i) => i.addEventListener('change', refreshPreview));
    renderOpts();
    $$('#btnLabel, #btnEmoji, #btnStyle', m.root).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
  }

  // ───────────── Recruiters ─────────────
  async function recruitersView() {
    const list = await ctx.api.get(`${ctx.base}/set-recruiters`);
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Quem mais recrutou</h3><p>Conta os sets aprovados em que a pessoa foi escolhida como recrutador.</p></div></div>
      <div class="card-body">${list.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Recrutador</th><th>Sets aprovados</th><th>Último</th></tr></thead><tbody>
        ${list.map((r, i) => html`<tr><td>${i + 1}</td><td><strong>@${r.user_tag || r.user_id}</strong><div class="subtle small">${r.user_id}</div></td><td>${fmtNumber(r.total)}</td><td title="${fmtDate(r.last_at)}">${fmtRelative(r.last_at)}</td></tr>`)}
      </tbody></table></div>` : emptyState('Ainda não há sets aprovados com recrutador.', 'users')}</div></div>`);
  }

  const views = { requests: requestsView, sets: setsView, recruiters: recruitersView };
  const show = (id) => { body.onclick = null; return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'requests', label: 'Pedidos' }, { id: 'sets', label: 'Configurar set' }, { id: 'recruiters', label: 'Recrutadores' }], 'requests', show));
  await show('requests');
}
