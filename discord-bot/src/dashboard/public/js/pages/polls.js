import { html, ic, $, notify, withLoading, fmtNumber, fmtDate, fmtRelative, emptyState, toggleRow, modal, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount } from '../components/common.js';
import { moduleSwitch } from '../components/moduleSwitch.js';

const LETTERS = 'ABCDEFGHIJ';

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Enquetes', 'Faça perguntas para o servidor com botões de voto e resultado em tempo real. Também pelo comando /enquete.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  moduleSwitch(root, ctx, 'polls', 'Enquetes', 'Desligado, os botões de voto avisam que está desligado.');
  const body = $('#tab-body', root);

  async function listView() {
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Enquetes</h3><p class="muted small">As 100 mais recentes.</p></div>
      <button class="btn btn-primary" id="new">${ic('plus')} Nova enquete</button></div><div class="card-body" id="list"></div></div>`);
    const load = async () => {
      const { rows } = await ctx.api.get(`${ctx.base}/polls`);
      const list = $('#list', body);
      if (!rows.length) { list.innerHTML = String(emptyState('Nenhuma enquete ainda. Clique em "Nova enquete" para criar a primeira.', 'list')); return; }
      list.innerHTML = String(html`<div class="grid grid-2">${rows.map((p) => {
        const total = p.counts.reduce((a, b) => a + b, 0);
        const max = Math.max(...p.counts);
        return html`<div class="card"><div class="card-body">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><strong>${p.question}</strong>
            <div class="muted small">#${p.id} · ${fmtNumber(p.voters)} pessoa(s) votaram · ${p.status === 'open' ? (p.ends_at ? `termina ${fmtRelative(p.ends_at)}` : 'sem prazo') : `encerrada ${fmtDate(p.ended_at)}`}</div></div>
            <span class="badge ${p.status === 'open' ? 'info' : 'success'}">${p.status === 'open' ? 'Aberta' : 'Encerrada'}</span></div>
          <div style="margin-top:14px;display:grid;gap:10px">${p.options.map((o, i) => {
            const pct = total ? Math.round((p.counts[i] / total) * 100) : 0;
            return html`<div><div style="display:flex;justify-content:space-between;font-size:13px"><span>${LETTERS[i]}. ${o}${p.status !== 'open' && total && p.counts[i] === max ? ' 🏆' : ''}</span><span class="muted">${pct}% · ${p.counts[i]}</span></div>
              <div style="height:6px;background:rgba(255,255,255,.06);margin-top:5px"><div style="height:100%;width:${pct}%;background:var(--primary-2);box-shadow:0 0 10px rgba(57,255,136,.5)"></div></div></div>`;
          })}</div>
          <div class="btn-group" style="margin-top:14px">
            ${p.url ? html`<a class="btn btn-ghost btn-sm" href="${p.url}" target="_blank" rel="noopener">${ic('external')} Abrir</a>` : ''}
            ${p.status === 'open' ? html`<button class="btn btn-ghost btn-sm" data-act="close" data-id="${p.id}">Encerrar</button>` : ''}
            <button class="btn btn-ghost btn-sm" data-act="delete" data-id="${p.id}">${ic('trash')} Apagar</button>
          </div></div></div>`;
      })}</div>`);
    };
    $('#list', body).addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const { act, id } = b.dataset;
      const del = act === 'delete';
      if (!(await confirmDialog({ title: `Enquete #${id}`, message: del ? 'Apagar a enquete e a mensagem do Discord?' : 'Encerrar a enquete agora e mostrar o resultado?', confirmLabel: del ? 'Apagar' : 'Encerrar', danger: del }))) return;
      const r = await withLoading(b, () => (del ? ctx.api.del(`${ctx.base}/polls/${id}`) : ctx.api.post(`${ctx.base}/polls/${id}/close`, {})));
      if (r) { notify.success('Feito'); load(); }
    });
    $('#new', body).addEventListener('click', () => createModal(load));
    ctx.on('poll:update', () => load());
    await load();
  }

  async function createModal(reload) {
    const m = modal({
      title: 'Nova enquete',
      body: html`<div class="field"><label>Pergunta</label><input class="input" id="question" maxlength="240" placeholder="Ex.: Qual o melhor horário para o evento?"></div>
        <div class="field"><label>Opções (uma por linha, de 2 a 10)</label><textarea class="textarea" id="options" rows="5" placeholder="Sexta 20h&#10;Sábado 18h&#10;Domingo 16h"></textarea></div>
        <div class="field"><label>Canal</label><div id="channel"></div></div>
        <div class="field"><label>Prazo (opcional)</label><input class="input" id="duration" placeholder="Ex.: 1d (vazio = fica aberta até você encerrar)"><div class="help">m = minutos, h = horas, d = dias, w = semanas</div></div>
        ${toggleRow('multi', false, 'Pode escolher mais de uma opção', '')}
        ${toggleRow('hide', false, 'Esconder o resultado até terminar', 'Os votos só aparecem quando a enquete for encerrada.')}`,
      actions: [{ label: 'Cancelar' }, { label: 'Publicar enquete', class: 'btn-primary', onClick: async ({ button, close }) => {
        const data = {
          question: $('#question', m.root).value.trim(), options: $('#options', m.root).value.split('\n').map((s) => s.trim()).filter(Boolean),
          channel_id: pick.getValue(), duration: $('#duration', m.root).value.trim() || null,
          multi: $('[name=multi]', m.root).checked, hide_results: $('[name=hide]', m.root).checked,
        };
        if (!data.question) return notify.warning('Escreva a pergunta');
        if (data.options.length < 2 || data.options.length > 10) return notify.warning('Coloque de 2 a 10 opções, uma por linha');
        if (!data.channel_id) return notify.warning('Escolha o canal');
        const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/polls`, data));
        if (r) { notify.success('Enquete publicada'); close(); reload(); }
      } }],
    });
    const pick = mount(m.root, '#channel', await channelPicker(ctx, null));
  }

  async function settingsView() {
    const s = await ctx.settings('polls');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Configurar enquetes</h3></div></div><div class="card-body"><div class="form-grid">
      <div class="field"><label>Quem pode criar enquetes</label><div id="managerRoles"></div><div class="help">Além de quem tem "Gerenciar servidor". Vale para o /enquete.</div></div>
      <div class="field"><label>Quem pode votar</label><div id="voterRoles"></div><div class="help">Vazio = todo mundo.</div></div>
      <div class="field"><label>Cargo para marcar quando sai enquete (opcional)</label><div id="pingRole"></div></div>
      <div class="field"><label>Cor da mensagem</label><input class="input" id="color" type="color" value="${s.color}"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div></div>`);
    const pick = {
      managerRoles: mount(body, '#managerRoles', await rolePicker(ctx, s.managerRoles)),
      voterRoles: mount(body, '#voterRoles', await rolePicker(ctx, s.voterRoles)),
      pingRole: mount(body, '#pingRole', await rolePicker(ctx, s.pingRole, { multiple: false, placeholder: 'Ninguém' })),
    };
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('polls', {
      managerRoles: pick.managerRoles.getValue(), voterRoles: pick.voterRoles.getValue(), pingRole: pick.pingRole.getValue() || null, color: $('#color', body).value,
    }), { success: 'Enquetes salvas' }));
  }

  const views = { list: listView, settings: settingsView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'list', label: 'Enquetes' }, { id: 'settings', label: 'Configurar' }], 'list', show));
  await show('list');
}
