import { html, ic, $, $$, notify, withLoading, modal, confirmDialog, fmtDate, fmtRelative, emptyState, toggleRow } from '../ui.js';
import { pageHead, channelPicker, mount, editorFor } from '../components/common.js';

const DAYS = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [7, 'Dom']];
const INTERVALS = [[30, '30 minutos'], [60, '1 hora'], [120, '2 horas'], [180, '3 horas'], [360, '6 horas'], [720, '12 horas'], [1440, '1 dia']];

const NEW = {
  name: '', channel_ids: [], mention: '', enabled: true, delete_previous: false,
  schedule: { type: 'weekly', days: [1, 2, 3, 4, 5, 6, 7], times: ['20:00'] },
  payload: { content: '', embeds: [{ title: '🔔 Lembrete', description: 'Escreva aqui a mensagem que será enviada automaticamente.', color: '#22c55e', fields: [] }], buttons: [] },
};

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Mensagens automáticas', 'Mensagens que o bot envia sozinho nos dias e horários escolhidos, ou a cada intervalo de tempo.',
    html`<button class="btn btn-primary" id="new">${ic('plus')} Nova mensagem automática</button>`)}<div id="list"></div>`);
  $('#new', root).addEventListener('click', () => editModal());
  const box = $('#list', root);
  let rows = [];
  let timezone = 'UTC';

  async function load() {
    const data = await ctx.api.get(`${ctx.base}/auto-messages`);
    rows = data.rows;
    timezone = data.timezone;
    const channels = await ctx.channels();
    const chName = (id) => `#${channels.find((c) => c.id === id)?.name || 'canal removido'}`;
    if (!rows.length) {
      box.innerHTML = String(html`<div class="card">${emptyState('Nenhuma mensagem automática ainda. Crie uma para avisos diários, regras, lembretes de evento e mais.', 'clock')}</div>`);
      return;
    }
    box.innerHTML = String(html`<div class="grid grid-2">${rows.map((am) => html`<div class="card">
      <div class="card-head"><div><h3>${am.name}</h3><p>${am.description} · ${am.channel_ids.map(chName).join(', ')}</p></div>
        ${am.enabled ? html`<span class="badge success">Ativa</span>` : html`<span class="badge">Pausada</span>`}</div>
      <div class="card-body"><div class="kv">
        <div><span>Próximo envio</span>${am.enabled && am.next_run_at ? `${fmtDate(am.next_run_at)} (${fmtRelative(am.next_run_at)})` : '—'}</div>
        <div><span>Último envio</span>${am.last_run_at ? fmtDate(am.last_run_at) : 'nunca'}</div>
        <div><span>Envios</span>${am.run_count}</div>
        ${am.last_error ? html`<div><span>Último erro</span><span class="badge danger" style="white-space:normal">${am.last_error}</span></div>` : ''}
        ${am.delete_previous ? html`<div><span>Mensagem anterior</span>apagada a cada envio</div>` : ''}
      </div></div>
      <div class="modal-foot">
        <button class="btn btn-danger btn-sm" data-del="${am.id}" title="Excluir">${ic('trash')}</button>
        <button class="btn btn-ghost btn-sm" data-toggle="${am.id}">${am.enabled ? 'Pausar' : 'Ativar'}</button>
        <button class="btn btn-ghost btn-sm" data-run="${am.id}">${ic('send')} Enviar agora</button>
        <button class="btn btn-primary btn-sm" data-edit="${am.id}">${ic('edit')} Editar</button>
      </div></div>`)}</div>`);
  }

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const am = rows.find((x) => x.id === Number(b.dataset.edit || b.dataset.del || b.dataset.toggle || b.dataset.run));
    if (!am) return;
    if (b.dataset.edit) editModal(am);
    if (b.dataset.toggle && await withLoading(b, () => ctx.api.post(`${ctx.base}/auto-messages/${am.id}/toggle`, { enabled: !am.enabled }), { success: am.enabled ? 'Mensagem pausada' : 'Mensagem ativada' })) load();
    if (b.dataset.run) {
      const res = await withLoading(b, () => ctx.api.post(`${ctx.base}/auto-messages/${am.id}/run`), { success: 'Mensagem enviada' });
      if (res?.errors?.length) notify.warning('Alguns canais falharam', res.errors.join(' • '));
      if (res) load();
    }
    if (b.dataset.del && await confirmDialog({ title: 'Excluir mensagem automática', message: `Excluir "${am.name}"? Ela não será mais enviada. Mensagens já enviadas continuam no Discord.`, confirmLabel: 'Excluir', danger: true })) {
      if (await withLoading(b, () => ctx.api.del(`${ctx.base}/auto-messages/${am.id}`), { success: 'Mensagem excluída' })) load();
    }
  });

  async function editModal(item) {
    const f = structuredClone(item || NEW);
    const roles = await ctx.roles();
    let times = f.schedule.type === 'weekly' ? [...f.schedule.times] : ['20:00'];
    const editor = await editorFor(ctx, f.payload);
    const m = modal({
      title: item ? `Editar: ${item.name}` : 'Nova mensagem automática',
      size: 'xl',
      body: html`<div class="form-grid" style="margin-bottom:18px">
          <div class="field"><label>Nome</label><input class="input" id="name" maxlength="60" value="${f.name}" placeholder="Ex: Lembrete do evento diário"><span class="help">Só aparece no painel.</span></div>
          <div class="field"><label>Canais</label><div id="channels"></div><span class="help">Até 10 canais.</span></div>
          <div class="field"><label>Mencionar</label><select class="select" id="mention">
            <option value="">Ninguém</option><option value="everyone" ${f.mention === 'everyone' ? 'selected' : ''}>@everyone</option><option value="here" ${f.mention === 'here' ? 'selected' : ''}>@here</option>
            ${roles.map((r) => html`<option value="${r.id}" ${f.mention === r.id ? 'selected' : ''}>@${r.name}</option>`)}</select></div>
        </div>
        <div class="card" style="margin-bottom:18px"><div class="card-head"><div><h3>Quando enviar</h3><p>Fuso horário do servidor: ${timezone}. Se o bot estiver desligado no horário, aquele envio é pulado.</p></div></div><div class="card-body">
          <div class="seg" id="type" style="margin-bottom:14px">
            <button type="button" class="seg-btn ${f.schedule.type === 'weekly' ? 'active' : ''}" data-type="weekly">Dias e horários</button>
            <button type="button" class="seg-btn ${f.schedule.type === 'interval' ? 'active' : ''}" data-type="interval">A cada intervalo</button></div>
          <div id="weekly"><div class="field" style="margin-bottom:12px"><label>Dias da semana</label><div class="day-picks">${DAYS.map(([n, l]) => html`<label class="day-pick"><input type="checkbox" value="${n}" ${f.schedule.type !== 'weekly' || f.schedule.days.includes(n) ? 'checked' : ''}><span>${l}</span></label>`)}</div>
              <div class="btn-group" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-xs" data-days="all">Todos</button><button type="button" class="btn btn-ghost btn-xs" data-days="week">Seg a sex</button><button type="button" class="btn btn-ghost btn-xs" data-days="weekend">Fim de semana</button></div></div>
            <div class="field"><label>Horários</label><div id="times" class="time-list"></div></div></div>
          <div id="interval" class="form-grid"><div class="field"><label>Enviar a cada</label><select class="select" id="every">${INTERVALS.map(([v, l]) => html`<option value="${v}" ${f.schedule.minutes === v ? 'selected' : ''}>${l}</option>`)}<option value="custom" ${f.schedule.type === 'interval' && !INTERVALS.some(([v]) => v === f.schedule.minutes) ? 'selected' : ''}>Outro (minutos)</option></select></div>
            <div class="field" id="customBox"><label>Minutos</label><input class="input" type="number" id="minutes" min="5" max="43200" value="${f.schedule.minutes || 60}"></div></div>
          <p class="subtle small" id="nextHint" style="margin-top:12px"></p>
        </div></div>
        <div class="card" style="margin-bottom:18px"><div class="card-body">
          ${toggleRow('enabled', f.enabled, 'Ativa', 'Desative para pausar sem apagar.')}
          ${toggleRow('delete_previous', f.delete_previous, 'Apagar a mensagem anterior', 'A cada envio, o bot apaga a mensagem que mandou da última vez no mesmo canal. Bom para avisos fixos, sem encher o canal.')}
        </div></div>
        <div id="editor"></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Salvar', class: 'btn-primary',
        onClick: async ({ button, close }) => {
          const schedule = readSchedule();
          const data = {
            id: item?.id, name: $('#name', m.root).value.trim(), channel_ids: channels.getValue(), mention: $('#mention', m.root).value || undefined,
            payload: editor.getValue(), schedule, enabled: $('[name=enabled]', m.root).checked, delete_previous: $('[name=delete_previous]', m.root).checked,
          };
          if (!data.name) return notify.warning('Dê um nome à mensagem automática');
          if (!data.channel_ids.length) return notify.warning('Escolha pelo menos um canal');
          if (schedule.type === 'weekly' && !schedule.days.length) return notify.warning('Escolha pelo menos um dia da semana');
          if (schedule.type === 'weekly' && !schedule.times.length) return notify.warning('Adicione pelo menos um horário');
          if (schedule.type === 'interval' && !(schedule.minutes >= 5)) return notify.warning('O intervalo mínimo é de 5 minutos');
          const saved = await withLoading(button, () => ctx.api.post(`${ctx.base}/auto-messages`, data), { success: 'Mensagem automática salva' });
          if (saved) { close(); load(); }
          return null;
        },
      }],
    });
    const channels = mount(m.root, '#channels', await channelPicker(ctx, f.channel_ids, { multiple: true }));
    $('#editor', m.root).appendChild(editor.el);
    let type = f.schedule.type;

    function readSchedule() {
      if (type === 'interval') {
        const sel = $('#every', m.root).value;
        return { type, minutes: sel === 'custom' ? Number($('#minutes', m.root).value) : Number(sel) };
      }
      return { type, days: $$('.day-pick input:checked', m.root).map((i) => Number(i.value)), times: [...new Set(times.filter(Boolean))].sort() };
    }
    function renderTimes() {
      $('#times', m.root).innerHTML = String(html`${times.map((t, i) => html`<span class="time-item"><input class="input" type="time" value="${t}" data-t="${i}"><button type="button" class="btn btn-ghost btn-xs btn-icon" data-rm="${i}" ${times.length === 1 ? 'disabled' : ''} title="Remover">${ic('x')}</button></span>`)}
        <button type="button" class="btn btn-ghost btn-sm" id="addTime" ${times.length >= 12 ? 'disabled' : ''}>${ic('plus')} Horário</button>`);
    }
    function sync() {
      $$('#type .seg-btn', m.root).forEach((b) => b.classList.toggle('active', b.dataset.type === type));
      $('#weekly', m.root).classList.toggle('hidden', type !== 'weekly');
      $('#interval', m.root).classList.toggle('hidden', type !== 'interval');
      $('#customBox', m.root).classList.toggle('hidden', $('#every', m.root).value !== 'custom');
      const s = readSchedule();
      const hint = $('#nextHint', m.root);
      if (s.type === 'weekly') {
        const names = DAYS.filter(([n]) => s.days.includes(n)).map(([, l]) => l);
        hint.textContent = s.days.length && s.times.length ? `Envia ${s.days.length === 7 ? 'todo dia' : `em: ${names.join(', ')}`} às ${s.times.join(', ')}.` : 'Escolha os dias e os horários.';
      } else hint.textContent = s.minutes >= 5 ? `O primeiro envio acontece ${s.minutes} minutos depois de salvar, e depois repete.` : '';
    }
    $('#type', m.root).addEventListener('click', (e) => { const b = e.target.closest('[data-type]'); if (b) { type = b.dataset.type; sync(); } });
    $('#times', m.root).addEventListener('input', (e) => { if (e.target.dataset.t) { times[Number(e.target.dataset.t)] = e.target.value; sync(); } });
    $('#times', m.root).addEventListener('click', (e) => {
      const rm = e.target.closest('[data-rm]');
      if (rm && times.length > 1) { times.splice(Number(rm.dataset.rm), 1); renderTimes(); sync(); }
      if (e.target.closest('#addTime') && times.length < 12) { times.push('12:00'); renderTimes(); sync(); }
    });
    $('#weekly', m.root).addEventListener('click', (e) => {
      const b = e.target.closest('[data-days]');
      if (!b) return;
      const pick = { all: [1, 2, 3, 4, 5, 6, 7], week: [1, 2, 3, 4, 5], weekend: [6, 7] }[b.dataset.days];
      $$('.day-pick input', m.root).forEach((i) => { i.checked = pick.includes(Number(i.value)); });
      sync();
    });
    $('#weekly', m.root).addEventListener('change', sync);
    $('#interval', m.root).addEventListener('input', sync);
    renderTimes();
    sync();
  }

  ctx.on('auto:run', () => load());
  await load();
}
