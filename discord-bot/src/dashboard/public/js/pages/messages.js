import { html, raw, ic, $, notify, withLoading, modal, confirmDialog, fmtDate, fmtRelative, pager, emptyState, statusBadge } from '../ui.js';
import { pageHead, tabs, channelPicker, mount, editorFor, memberSearch } from '../components/common.js';
import { qs } from '../api.js';

const REPEAT = { 0: 'Não repetir', 60: 'A cada hora', 360: 'A cada 6 horas', 720: 'A cada 12 horas', 1440: 'Diariamente', 10080: 'Semanalmente' };

/** Opens a modal to pick date/time + repetition. Resolves { run_at, repeat_minutes } or null. */
export function scheduleDialog(timezone) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const now = new Date(Date.now() + 10 * 60_000);
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    modal({
      title: 'Agendar envio',
      body: html`<div class="form-grid"><div class="field"><label>Data e hora</label><input class="input" type="datetime-local" id="s-at" value="${local}"><span class="help">Fuso horário do servidor: ${timezone}</span></div>
        <div class="field"><label>Repetição</label><select class="select" id="s-repeat">${Object.entries(REPEAT).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div></div>`,
      onClose: () => finish(null),
      actions: [
        { label: 'Cancelar', onClick: ({ close }) => { finish(null); close(); } },
        { label: raw(`${ic('calendar')} Agendar`), class: 'btn-primary', onClick: ({ close, root }) => { finish({ run_at: $('#s-at', root).value, repeat_minutes: Number($('#s-repeat', root).value) }); close(); } },
      ],
    });
  });
}

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Central de mensagens', 'Crie mensagens e embeds com prévia, envie, agende, edite e reutilize modelos.')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const general = { timezone: ctx.guild.timezone || 'UTC' };
  let editing = null; // { channel_id, message_id } when editing an existing bot message
  let pendingPayload = null;

  async function composeView() {
    const templates = await ctx.api.get(`${ctx.base}/templates`);
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3 id="compose-title">${editing ? 'Editando mensagem do bot' : 'Nova mensagem'}</h3><p id="compose-sub">${editing ? `ID ${editing.message_id}` : 'Monte a mensagem e envie para um canal.'}</p></div>
        <div class="btn-group">
          <select class="select" id="tpl" style="width:auto;min-width:200px"><option value="">Carregar modelo…</option>${templates.map((t) => html`<option value="${t.id}">${t.name}</option>`)}</select>
          <button class="btn btn-ghost btn-sm" id="load-existing">${ic('edit')} Editar mensagem existente</button>
        </div></div>
      <div class="card-body"><div class="field" style="max-width:420px;margin-bottom:18px"><label>Canal de destino</label><div id="channel"></div></div><div id="editor"></div></div>
      <div class="modal-foot" id="actions"></div></div>`);
    const channel = mount(body, '#channel', await channelPicker(ctx, editing?.channel_id));
    const editor = await editorFor(ctx, pendingPayload || undefined);
    pendingPayload = null;
    $('#editor', body).appendChild(editor.el);

    const renderActions = () => {
      $('#actions', body).innerHTML = String(editing
        ? html`<button class="btn btn-ghost" id="cancel-edit">Cancelar edição</button><button class="btn btn-primary" id="save-edit">${ic('save')} Salvar edição</button>`
        : html`<button class="btn btn-ghost" id="save-tpl">${ic('save')} Salvar como modelo</button><button class="btn btn-ghost" id="schedule">${ic('calendar')} Agendar</button><button class="btn btn-primary" id="send">${ic('send')} Enviar agora</button>`);
    };
    renderActions();

    $('#tpl', body).addEventListener('change', (e) => {
      const tpl = templates.find((t) => t.id === Number(e.target.value));
      if (tpl) { editor.setValue(tpl.payload); notify.info('Modelo carregado', tpl.name); }
    });

    $('#load-existing', body).addEventListener('click', () => {
      const m = modal({
        title: 'Editar mensagem enviada pelo bot',
        body: html`<div class="field"><label>Link da mensagem</label><input class="input" id="link" placeholder="https://discord.com/channels/…/…/…"><span class="help">Clique com o botão direito na mensagem no Discord → Copiar link da mensagem. Apenas mensagens do próprio bot podem ser editadas.</span></div>`,
        actions: [{ label: 'Cancelar' }, {
          label: 'Carregar', class: 'btn-primary',
          onClick: async ({ button, close }) => {
            const match = $('#link', m.root).value.match(/channels\/(\d+)\/(\d+)\/(\d+)/);
            if (!match) return notify.warning('Link inválido');
            if (match[1] !== ctx.guildId) return notify.warning('A mensagem é de outro servidor');
            const data = await withLoading(button, () => ctx.api.post(`${ctx.base}/messages/load`, { channel_id: match[2], message_id: match[3] }));
            if (!data) return null;
            close();
            editing = { channel_id: data.channel_id, message_id: data.message_id };
            pendingPayload = data.payload;
            return composeView();
          },
        }],
      });
    });

    body.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'send') {
        if (!channel.getValue()) return notify.warning('Selecione um canal');
        const res = await withLoading(b, () => ctx.api.post(`${ctx.base}/messages/send`, { channel_id: channel.getValue(), payload: editor.getValue() }), { success: 'Mensagem enviada!' });
        if (res?.url) notify.info('Mensagem publicada', 'Disponível em "Mensagens enviadas" para edição.');
      }
      if (b.id === 'schedule') {
        if (!channel.getValue()) return notify.warning('Selecione um canal');
        const when = await scheduleDialog(general.timezone);
        if (!when) return;
        await withLoading(b, () => ctx.api.post(`${ctx.base}/scheduled`, { channel_ids: [channel.getValue()], payload: editor.getValue(), ...when }), { success: 'Mensagem agendada' });
      }
      if (b.id === 'save-tpl') {
        const m = modal({
          title: 'Salvar modelo',
          body: html`<div class="field"><label>Nome do modelo</label><input class="input" id="tpl-name" maxlength="60"></div>`,
          actions: [{ label: 'Cancelar' }, {
            label: 'Salvar', class: 'btn-primary',
            onClick: async ({ button, close }) => {
              const name = $('#tpl-name', m.root).value.trim();
              if (!name) return notify.warning('Informe um nome');
              const existing = templates.find((t) => t.name === name);
              const ok = await withLoading(button, () => ctx.api.post(`${ctx.base}/templates`, { id: existing?.id, name, payload: editor.getValue() }), { success: 'Modelo salvo' });
              if (ok) close();
              return null;
            },
          }],
        });
      }
      if (b.id === 'save-edit') {
        await withLoading(b, () => ctx.api.put(`${ctx.base}/messages/${editing.message_id}`, { channel_id: editing.channel_id, payload: editor.getValue() }), { success: 'Mensagem editada no Discord' });
      }
      if (b.id === 'cancel-edit') { editing = null; composeView(); }
    };
  }

  async function sentView() {
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/messages/sent${qs({ page })}`);
      if (!data.rows.length) { body.innerHTML = String(html`<div class="card">${emptyState('Nenhuma mensagem enviada pelo painel ainda.', 'message')}</div>`); return; }
      body.innerHTML = String(html`<div class="card"><div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>Canal</th><th>Prévia</th><th>Origem</th><th>Enviada</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td>#${r.channel_name || r.channel_id}</td><td class="truncate" style="max-width:320px">${r.payload.embeds?.[0]?.title || r.payload.content || '(embed)'}</td>
          <td><span class="badge">${{ message: 'Mensagem', announcement: 'Anúncio', scheduled: 'Agendada', auto: 'Automática' }[r.source] || r.source}</span></td><td title="${fmtDate(r.created_at)}">${fmtRelative(r.created_at)}${r.updated_at ? html` <span class="badge info">editada</span>` : ''}</td>
          <td class="actions"><a class="btn btn-ghost btn-xs" href="https://discord.com/channels/${ctx.guildId}/${r.channel_id}/${r.message_id}" target="_blank" rel="noopener">${ic('external')}</a>
          <button class="btn btn-ghost btn-xs" data-edit="${r.id}">${ic('edit')} Editar</button> <button class="btn btn-danger btn-xs" data-del="${r.id}">${ic('trash')}</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div></div></div>`);
      $('#pg', body).appendChild(pager(data, load));
      body.onclick = async (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const row = data.rows.find((r) => r.id === Number(b.dataset.edit || b.dataset.del));
        if (b.dataset.edit) { editing = { channel_id: row.channel_id, message_id: row.message_id }; pendingPayload = row.payload; switchTo('compose'); }
        if (b.dataset.del) {
          if (!(await confirmDialog({ title: 'Excluir mensagem', message: 'A mensagem será apagada do Discord.', confirmLabel: 'Excluir', danger: true }))) return;
          await withLoading(b, () => ctx.api.del(`${ctx.base}/messages/sent/${row.id}`), { success: 'Mensagem excluída' });
          load(data.page);
        }
      };
    };
    await load();
  }

  async function scheduledView() {
    const channels = await ctx.channels();
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/scheduled${qs({ page })}`);
      if (!data.rows.length) { body.innerHTML = String(html`<div class="card">${emptyState('Nenhum agendamento.', 'calendar')}</div>`); return; }
      body.innerHTML = String(html`<div class="card"><div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>Status</th><th>Tipo</th><th>Canais</th><th>Próximo envio</th><th>Repetição</th><th>Execuções</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td>${statusBadge(r.status)}</td><td>${r.kind === 'announcement' ? 'Anúncio' : 'Mensagem'}</td>
          <td class="small">${r.channel_ids.map((id) => `#${channels.find((c) => c.id === id)?.name || id}`).join(', ')}</td>
          <td class="nowrap">${fmtDate(r.run_at)}<div class="subtle small">${r.status === 'pending' ? fmtRelative(r.run_at) : ''}</div></td>
          <td>${REPEAT[r.repeat_minutes] || `${r.repeat_minutes} min`}</td><td>${r.run_count}${r.last_error ? html` <span class="badge danger" title="${r.last_error}">erro</span>` : ''}</td>
          <td class="actions">${r.status === 'pending' ? html`<button class="btn btn-danger btn-xs" data-cancel="${r.id}">Cancelar</button>` : ''}</td></tr>`)}
      </tbody></table></div><div id="pg"></div></div></div>`);
      $('#pg', body).appendChild(pager(data, load));
      body.onclick = async (e) => {
        const b = e.target.closest('[data-cancel]');
        if (!b) return;
        if (!(await confirmDialog({ title: 'Cancelar agendamento', message: 'O envio programado não será realizado.', confirmLabel: 'Cancelar envio', danger: true }))) return;
        await withLoading(b, () => ctx.api.del(`${ctx.base}/scheduled/${b.dataset.cancel}`), { success: 'Agendamento cancelado' });
        load(data.page);
      };
    };
    ctx.on('scheduled:run', () => { if ($('#pg', body)) load(); });
    await load();
  }

  async function templatesView() {
    const list = await ctx.api.get(`${ctx.base}/templates`);
    if (!list.length) { body.innerHTML = String(html`<div class="card">${emptyState('Nenhum modelo salvo. Crie uma mensagem e clique em "Salvar como modelo".', 'layers')}</div>`); return; }
    body.innerHTML = String(html`<div class="card"><div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>Nome</th><th>Embeds</th><th>Atualizado</th><th></th></tr></thead><tbody>
      ${list.map((t) => html`<tr><td><strong>${t.name}</strong></td><td>${t.payload.embeds?.length || 0}</td><td>${fmtDate(t.updated_at)}</td>
        <td class="actions"><button class="btn btn-ghost btn-xs" data-use="${t.id}">Usar</button> <button class="btn btn-danger btn-xs" data-del="${t.id}">${ic('trash')}</button></td></tr>`)}
    </tbody></table></div></div></div>`);
    body.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const tpl = list.find((t) => t.id === Number(b.dataset.use || b.dataset.del));
      if (b.dataset.use) { editing = null; pendingPayload = tpl.payload; switchTo('compose'); }
      if (b.dataset.del && await confirmDialog({ title: 'Excluir modelo', message: `Excluir "${tpl.name}"?`, confirmLabel: 'Excluir', danger: true })) {
        await withLoading(b, () => ctx.api.del(`${ctx.base}/templates/${tpl.id}`), { success: 'Modelo excluído' });
        templatesView();
      }
    };
  }

  async function dmView() {
    let enabled = false;
    try { enabled = (await ctx.settings('messages')).allowDirectMessages; } catch { /* no settings access */ }
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Mensagem privada</h3><p>Envie uma DM para um membro deste servidor. A mensagem é identificada com o nome do servidor e registrada na auditoria.</p></div></div>
      <div class="card-body">${enabled ? html`<div class="field" style="max-width:420px;margin-bottom:18px"><label>Membro</label><div id="member"></div></div><div id="editor"></div>`
        : html`<div class="callout warning">O envio de mensagens privadas está desativado. Um administrador pode ativá-lo em Configurações → Mensagens privadas.</div>`}</div>
      ${enabled ? html`<div class="modal-foot"><button class="btn btn-primary" id="send-dm">${ic('send')} Enviar mensagem privada</button></div>` : ''}</div>`);
    if (!enabled) return;
    const member = memberSearch(ctx);
    $('#member', body).replaceWith(member.el);
    const editor = await editorFor(ctx, { content: '', embeds: [{ title: '', description: '', color: '#22c55e', fields: [] }], buttons: [] });
    $('#editor', body).appendChild(editor.el);
    body.onclick = async (e) => {
      if (e.target.closest('#send-dm')) {
        const userId = member.getValue();
        if (!userId) return notify.warning('Selecione um membro');
        if (!(await confirmDialog({ title: 'Enviar mensagem privada', message: 'Confirma o envio desta mensagem privada?', confirmLabel: 'Enviar' }))) return;
        await withLoading(e.target.closest('button'), () => ctx.api.post(`${ctx.base}/messages/dm`, { user_id: userId, payload: editor.getValue() }), { success: 'Mensagem privada enviada' });
      }
    };
  }

  const views = { compose: composeView, sent: sentView, scheduled: scheduledView, templates: templatesView, dm: dmView };
  const list = [{ id: 'compose', label: 'Criar mensagem' }, { id: 'sent', label: 'Mensagens enviadas' }, { id: 'scheduled', label: 'Agendadas' }, { id: 'templates', label: 'Modelos' }, { id: 'dm', label: 'Mensagem privada' }];
  const show = (id) => { body.onclick = null; return views[id]().catch((err) => notify.error('Erro', err.message)); };
  let tabsEl = tabs(list, 'compose', show);
  $('#tabs', root).replaceWith(tabsEl);
  function switchTo(id) {
    const fresh = tabs(list, id, show);
    tabsEl.replaceWith(fresh);
    tabsEl = fresh;
    show(id);
  }
  await show('compose');
}
