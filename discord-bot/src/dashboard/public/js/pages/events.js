import { html, ic, $, notify, withLoading, fmtNumber, fmtDate, fmtRelative, emptyState, toggleRow, modal, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount } from '../components/common.js';
import { moduleSwitch } from '../components/moduleSwitch.js';

const STATUS = { open: ['info', 'Inscrições abertas'], closed: ['warning', 'Inscrições fechadas'], ended: ['success', 'Encerrado'], cancelled: ['', 'Cancelado'] };
const badge = (s) => { const [c, l] = STATUS[s] || ['', s]; return html`<span class="badge ${c}">${l}</span>`; };
const pad = (n) => String(n).padStart(2, '0');
const localInput = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Eventos', 'Crie eventos com inscrição pelo Discord: botões Participar, Talvez e Sair, limite de vagas, cargo para os inscritos e lembrete antes de começar.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  moduleSwitch(root, ctx, 'events', 'Eventos', 'Desligado, os botões dos eventos param de funcionar.');
  const body = $('#tab-body', root);

  async function listView() {
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Eventos</h3><p class="muted small">Os 100 mais recentes, do mais novo para o mais antigo.</p></div>
      <button class="btn btn-primary" id="new">${ic('plus')} Novo evento</button></div><div class="card-body" id="list"></div></div>`);
    const load = async () => {
      const { rows } = await ctx.api.get(`${ctx.base}/events`);
      const list = $('#list', body);
      if (!rows.length) { list.innerHTML = String(emptyState('Nenhum evento ainda. Clique em "Novo evento" para criar o primeiro.', 'calendar')); return; }
      list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Evento</th><th>Quando</th><th>Situação</th><th>Confirmados</th><th></th></tr></thead><tbody>
        ${rows.map((e) => html`<tr>
          <td class="mono">${e.id}</td>
          <td><strong>${e.title}</strong><div class="muted small">${e.location || ''}${e.location && e.host_tag ? ' · ' : ''}${e.host_tag ? `por ${e.host_tag}` : ''}</div></td>
          <td class="nowrap">${fmtDate(e.starts_at)}<div class="muted small">${fmtRelative(e.starts_at)}</div></td>
          <td>${badge(e.status)}</td>
          <td>${fmtNumber(e.yes)}${e.slots ? html`<span class="muted">/${e.slots}</span>` : ''}${e.maybe ? html`<div class="muted small">+${e.maybe} talvez</div>` : ''}</td>
          <td class="nowrap"><div class="btn-group">
            <button class="btn btn-ghost btn-sm" data-act="people" data-id="${e.id}">${ic('users')} Inscritos</button>
            ${e.url ? html`<a class="btn btn-ghost btn-sm" href="${e.url}" target="_blank" rel="noopener" title="Abrir no Discord">${ic('external')}</a>` : ''}
            ${e.status === 'open' ? html`<button class="btn btn-ghost btn-sm" data-act="close" data-id="${e.id}">Fechar inscrições</button>` : ''}
            ${e.status === 'closed' ? html`<button class="btn btn-ghost btn-sm" data-act="open" data-id="${e.id}">Reabrir</button>` : ''}
            ${['open', 'closed'].includes(e.status) ? html`<button class="btn btn-ghost btn-sm" data-act="end" data-id="${e.id}">Encerrar</button><button class="btn btn-ghost btn-sm" data-act="cancel" data-id="${e.id}">Cancelar</button>` : html`<button class="btn btn-ghost btn-sm" data-act="delete" data-id="${e.id}">${ic('trash')}</button>`}
          </div></td></tr>`)}</tbody></table></div>`);
    };
    $('#list', body).addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-act]'); if (!b) return;
      const { act, id } = b.dataset;
      if (act === 'people') return attendees(id);
      const text = { close: 'Fechar as inscrições? Ninguém mais consegue entrar.', open: 'Reabrir as inscrições?', end: 'Encerrar o evento agora?', cancel: 'Cancelar o evento? Os confirmados são avisados no canal.', delete: 'Apagar o evento e a mensagem do Discord?' }[act];
      if (!(await confirmDialog({ title: `Evento #${id}`, message: text, confirmLabel: 'Confirmar', danger: ['cancel', 'delete'].includes(act) }))) return;
      const r = await withLoading(b, () => (act === 'delete' ? ctx.api.del(`${ctx.base}/events/${id}`) : ctx.api.post(`${ctx.base}/events/${id}/${act}`, {})));
      if (r) { notify.success('Feito'); load(); }
    });
    $('#new', body).addEventListener('click', () => createModal(load));
    ctx.on('event:update', () => load());
    await load();
  }

  async function attendees(id) {
    const { event, rows } = await ctx.api.get(`${ctx.base}/events/${id}/attendees`);
    const yes = rows.filter((r) => r.status === 'yes');
    const maybe = rows.filter((r) => r.status === 'maybe');
    const copy = () => navigator.clipboard?.writeText(yes.map((r) => r.user_tag || r.user_id).join('\n')).then(() => notify.success('Lista copiada'));
    const m = modal({
      title: `Inscritos: ${event.title}`,
      body: html`<p class="muted small">${yes.length} confirmado(s)${event.slots ? ` de ${event.slots} vagas` : ''} · ${maybe.length} talvez</p>
        ${rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Resposta</th><th>Quando</th></tr></thead><tbody>
          ${[...yes, ...maybe].map((r, i) => html`<tr><td>${i + 1}</td><td>${r.user_tag || r.user_id}<div class="muted small mono">${r.user_id}</div></td><td>${r.status === 'yes' ? html`<span class="badge success">Confirmado</span>` : html`<span class="badge">Talvez</span>`}</td><td class="small">${fmtDate(r.created_at)}</td></tr>`)}
        </tbody></table></div>` : emptyState('Ninguém se inscreveu ainda.', 'users')}`,
      actions: [{ label: 'Copiar confirmados', onClick: () => copy() }, { label: 'Fechar', class: 'btn-primary' }],
    });
    return m;
  }

  async function createModal(reload) {
    const m = modal({
      title: 'Novo evento',
      body: html`<div class="field"><label>Nome do evento</label><input class="input" id="title" maxlength="200" placeholder="Ex.: Corrida de rua, Reunião geral, Ação na praça"></div>
        <div class="field"><label>Descrição (opcional)</label><textarea class="textarea" id="description" rows="3" maxlength="2000"></textarea></div>
        <div class="grid grid-2"><div class="field"><label>Data e hora</label><input class="input" id="starts" type="datetime-local" value="${localInput(Date.now() + 86_400_000)}"></div>
        <div class="field"><label>Vagas</label><input class="input" id="slots" type="number" min="0" max="1000" value="0"><div class="help">0 = sem limite</div></div></div>
        <div class="field"><label>Local (opcional)</label><input class="input" id="location" maxlength="200" placeholder="Ex.: Praça central, call de eventos"></div>
        <div class="field"><label>Canal</label><div id="channel"></div></div>
        <div class="field"><label>Cargo para quem confirmar (opcional)</label><div id="role"></div><div class="help">O bot dá o cargo ao confirmar e tira ao sair.</div></div>
        <div class="field"><label>Imagem (link, opcional)</label><input class="input" id="image" maxlength="500" placeholder="https://..."></div>`,
      actions: [{ label: 'Cancelar' }, { label: 'Publicar evento', class: 'btn-primary', onClick: async ({ button, close }) => {
        const starts = new Date($('#starts', m.root).value).getTime();
        const data = {
          title: $('#title', m.root).value.trim(), description: $('#description', m.root).value.trim(), starts_at: starts,
          slots: Number($('#slots', m.root).value) || 0, location: $('#location', m.root).value.trim(), channel_id: pick.channel.getValue(),
          role_id: pick.role.getValue() || null, image: $('#image', m.root).value.trim(),
        };
        if (!data.title) return notify.warning('Dê um nome para o evento');
        if (!starts || starts < Date.now()) return notify.warning('Escolha uma data no futuro');
        if (!data.channel_id) return notify.warning('Escolha o canal');
        const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/events`, data));
        if (r) { notify.success('Evento publicado'); close(); reload(); }
      } }],
    });
    const pick = {
      channel: mount(m.root, '#channel', await channelPicker(ctx, null)),
      role: mount(m.root, '#role', await rolePicker(ctx, null, { multiple: false, manageableOnly: true, placeholder: 'Nenhum' })),
    };
  }

  async function settingsView() {
    const s = await ctx.settings('events');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Configurar eventos</h3></div></div><div class="card-body"><div class="form-grid">
      <div class="field"><label>Quem pode criar eventos</label><div id="managerRoles"></div><div class="help">Além de quem tem "Gerenciar servidor".</div></div>
      <div class="field"><label>Quem pode se inscrever</label><div id="allowedRoles"></div><div class="help">Vazio = todo mundo.</div></div>
      <div class="field"><label>Cargo para marcar quando sai evento (opcional)</label><div id="pingRole"></div></div>
      <div class="field"><label>Lembrete antes de começar (minutos)</label><input class="input" id="reminderMinutes" type="number" min="0" max="1440" value="${s.reminderMinutes}"><div class="help">0 = sem lembrete. O bot marca os confirmados no canal.</div></div>
      <div class="field"><label>Cor da mensagem</label><input class="input" id="color" type="color" value="${s.color}"></div></div>
      ${toggleRow('dmReminder', s.dmReminder, 'Mandar o lembrete também no privado', 'Cada confirmado recebe uma mensagem do bot.')}
      ${toggleRow('removeRoleAtEnd', s.removeRoleAtEnd, 'Tirar o cargo do evento quando ele terminar', '')}
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div></div>`);
    const pick = {
      managerRoles: mount(body, '#managerRoles', await rolePicker(ctx, s.managerRoles)),
      allowedRoles: mount(body, '#allowedRoles', await rolePicker(ctx, s.allowedRoles)),
      pingRole: mount(body, '#pingRole', await rolePicker(ctx, s.pingRole, { multiple: false, placeholder: 'Ninguém' })),
    };
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('events', {
      managerRoles: pick.managerRoles.getValue(), allowedRoles: pick.allowedRoles.getValue(), pingRole: pick.pingRole.getValue() || null,
      reminderMinutes: Math.max(0, Math.min(1440, Number($('#reminderMinutes', body).value) || 0)), color: $('#color', body).value,
      dmReminder: $('[name=dmReminder]', body).checked, removeRoleAtEnd: $('[name=removeRoleAtEnd]', body).checked,
    }), { success: 'Eventos salvos' }));
  }

  const views = { list: listView, settings: settingsView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'list', label: 'Eventos' }, { id: 'settings', label: 'Configurar' }], 'list', show));
  await show('list');
}
