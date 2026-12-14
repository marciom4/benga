import { html, ic, $, notify, withLoading, fmtNumber, fmtDate, fmtRelative, emptyState, toggleRow, modal, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, moduleDisabledNotice } from '../components/common.js';

const STATUS = { running: ['info', 'Em andamento'], ended: ['success', 'Encerrado'], cancelled: ['', 'Cancelado'] };
const badge = (s) => { const [c, l] = STATUS[s] || ['', s]; return html`<span class="badge ${c}">${l}</span>`; };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Sorteios', 'Crie sorteios com botão de participar, requisitos e sorteio automático no fim. Também pelo comando /sorteio.')}
    ${moduleDisabledNotice(ctx, 'giveaways', 'Sorteios')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function listView() {
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Sorteios</h3><p class="muted small">Os 100 mais recentes.</p></div>
      <button class="btn btn-primary" id="new">${ic('plus')} Novo sorteio</button></div><div class="card-body" id="list"></div></div>`);
    const load = async () => {
      const { rows } = await ctx.api.get(`${ctx.base}/giveaways`);
      const list = $('#list', body);
      if (!rows.length) { list.innerHTML = String(emptyState('Nenhum sorteio ainda. Clique em "Novo sorteio" para criar o primeiro.', 'gift')); return; }
      list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Prêmio</th><th>Situação</th><th>Participantes</th><th>Ganhadores</th><th>Termina / terminou</th><th></th></tr></thead><tbody>
        ${rows.map((g) => html`<tr>
          <td class="mono">${g.id}</td>
          <td><strong>${g.prize}</strong><div class="muted small">por ${g.host_tag || '—'}</div></td>
          <td>${badge(g.status)}</td>
          <td>${fmtNumber(g.entries)}</td>
          <td>${g.winner_ids?.length ? html`<span class="small">${g.winner_ids.length} sorteado(s)</span>` : html`<span class="muted small">${g.winners} vaga(s)</span>`}</td>
          <td class="nowrap" title="${fmtDate(g.ends_at)}">${g.status === 'running' ? fmtRelative(g.ends_at) : fmtDate(g.ended_at || g.ends_at)}</td>
          <td class="nowrap"><div class="btn-group">
            ${g.url ? html`<a class="btn btn-ghost btn-sm" href="${g.url}" target="_blank" rel="noopener" title="Abrir no Discord">${ic('external')}</a>` : ''}
            ${g.status === 'running' ? html`<button class="btn btn-ghost btn-sm" data-act="end" data-id="${g.id}">Encerrar agora</button><button class="btn btn-ghost btn-sm" data-act="cancel" data-id="${g.id}">Cancelar</button>` : ''}
            ${g.status === 'ended' ? html`<button class="btn btn-ghost btn-sm" data-act="reroll" data-id="${g.id}">${ic('refresh')} Sortear de novo</button>` : ''}
          </div></td></tr>`)}</tbody></table></div>`);
    };
    $('#list', body).addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const { act, id } = b.dataset;
      const text = { end: 'Encerrar agora e sortear os ganhadores?', cancel: 'Cancelar este sorteio? Ninguém ganha.', reroll: 'Sortear um novo ganhador entre os participantes?' }[act];
      if (!(await confirmDialog({ title: `Sorteio #${id}`, message: text, confirmLabel: 'Confirmar', danger: act === 'cancel' }))) return;
      const r = await withLoading(b, () => ctx.api.post(`${ctx.base}/giveaways/${id}/${act}`, {}));
      if (r) { notify.success('Feito'); load(); }
    });
    $('#new', body).addEventListener('click', () => createModal(load));
    ctx.on('giveaway:update', () => load());
    await load();
  }

  async function createModal(reload) {
    const m = modal({
      title: 'Novo sorteio',
      body: html`<div class="field"><label>Prêmio</label><input class="input" id="prize" maxlength="200" placeholder="Ex.: Nitro de 1 mês"></div>
        <div class="field"><label>Descrição (opcional)</label><textarea class="textarea" id="description" rows="2" maxlength="1000"></textarea></div>
        <div class="field"><label>Canal</label><div id="channel"></div></div>
        <div class="grid grid-2"><div class="field"><label>Duração</label><input class="input" id="duration" value="1d" placeholder="30m, 2h, 1d, 1w"><div class="help">m = minutos, h = horas, d = dias, w = semanas</div></div>
        <div class="field"><label>Ganhadores</label><input class="input" id="winners" type="number" min="1" max="50" value="1"></div></div>
        <div class="field-label">Requisitos para participar (opcionais)</div>
        <div class="field"><label>Precisa ter um destes cargos</label><div id="roles"></div></div>
        <div class="grid grid-2"><div class="field"><label>Nível mínimo</label><input class="input" id="min_level" type="number" min="0" max="500" value="0"><div class="help">Usa o sistema de níveis.</div></div>
        <div class="field"><label>Dias mínimos no servidor</label><input class="input" id="min_days" type="number" min="0" max="3650" value="0"></div></div>`,
      actions: [{ label: 'Cancelar' }, { label: 'Criar sorteio', class: 'btn-primary', onClick: async ({ button, close }) => {
        const data = {
          prize: $('#prize', m.root).value.trim(), description: $('#description', m.root).value.trim(), channel_id: pick.channel.getValue(),
          duration: $('#duration', m.root).value.trim(), winners: Number($('#winners', m.root).value), required_roles: pick.roles.getValue(),
          min_level: Number($('#min_level', m.root).value), min_days: Number($('#min_days', m.root).value),
        };
        if (!data.prize) return notify.warning('Escreva o prêmio');
        if (!data.channel_id) return notify.warning('Escolha o canal');
        const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/giveaways`, data));
        if (r) { notify.success('Sorteio criado', `Termina ${fmtDate(r.ends_at)}`); close(); reload(); }
      } }],
    });
    const pick = {
      channel: mount(m.root, '#channel', await channelPicker(ctx, null)),
      roles: mount(m.root, '#roles', await rolePicker(ctx, [], { multiple: true })),
    };
  }

  async function settingsView() {
    const s = await ctx.settings('giveaways');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Configurar sorteios</h3></div></div><div class="card-body">
      <div class="field"><label>Cargos que podem criar e gerenciar sorteios</label><div id="managerRoles"></div><div class="help">Além de quem tem "Gerenciar servidor". Vale para o comando /sorteio.</div></div>
      <div class="field"><label>Cargo para marcar quando um sorteio começa (opcional)</label><div id="pingRole"></div></div>
      <div class="grid grid-2"><div class="field"><label>Cor da mensagem</label><input class="input" id="color" type="color" value="${s.color}"></div>
      <div class="field"><label>Emoji do botão</label><input class="input" id="emoji" value="${s.emoji}" maxlength="64"></div></div>
      ${toggleRow('dmWinners', s.dmWinners, 'Avisar ganhadores no privado', 'O bot manda uma mensagem para cada ganhador.')}
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div></div>`);
    const pick = {
      managerRoles: mount(body, '#managerRoles', await rolePicker(ctx, s.managerRoles, { multiple: true })),
      pingRole: mount(body, '#pingRole', await rolePicker(ctx, s.pingRole, { multiple: false, placeholder: 'Ninguém' })),
    };
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('giveaways', {
      managerRoles: pick.managerRoles.getValue(), pingRole: pick.pingRole.getValue() || null,
      color: $('#color', body).value, emoji: $('#emoji', body).value.trim() || '🎉', dmWinners: $('[name=dmWinners]', body).checked,
    }), { success: 'Sorteios salvos' }));
  }

  const views = { list: listView, settings: settingsView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'list', label: 'Sorteios' }, { id: 'settings', label: 'Configurar' }], 'list', show));
  await show('list');
}
