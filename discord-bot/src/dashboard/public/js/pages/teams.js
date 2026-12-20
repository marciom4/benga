import { html, ic, $, notify, withLoading, fmtNumber, fmtDate, fmtRelative, pager, emptyState, toggleRow, modal, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor, memberSearch } from '../components/common.js';
import { moduleSwitch } from '../components/moduleSwitch.js';
import { qs } from '../api.js';

const hrs = (ms) => { const m = Math.max(0, Math.round((ms || 0) / 60_000)); const h = Math.floor(m / 60); return h ? `${h}h ${String(m % 60).padStart(2, '0')}min` : `${m}min`; };
const statCard = (label, value, iconName) => html`<div class="card stat"><div class="stat-icon">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${value}</div></div>`;
const RANGES = { '1d': 'Últimas 24 horas', '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias', '90d': 'Últimos 90 dias' };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Equipes e bate-ponto', 'Organize a equipe em times e acompanhe quem está em serviço. Os membros batem ponto pelos botões no Discord ou pelo comando /ponto.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const drawSwitch = moduleSwitch(root, ctx, 'teams', 'Bate-ponto', 'Desligado, os botões do bate-ponto avisam que está desligado.');
  const body = $('#tab-body', root);
  let range = '7d';

  // ───── Em serviço e ranking ─────
  async function dutyView() {
    body.innerHTML = String(html`<div class="toolbar" style="margin-bottom:16px"><select class="select" id="range" style="max-width:220px">${Object.entries(RANGES).map(([k, v]) => html`<option value="${k}" ${k === range ? 'selected' : ''}>${v}</option>`)}</select></div><div id="duty"></div>`);
    const load = async () => {
      const d = await ctx.api.get(`${ctx.base}/teams${qs({ range })}`);
      $('#duty', body).innerHTML = String(html`<div class="grid grid-3">
          ${statCard('Em serviço agora', fmtNumber(d.onDuty.length), 'users')}
          ${statCard(`Horas no período`, hrs(d.totalMs), 'clock')}
          ${statCard('Pessoas que bateram ponto', fmtNumber(d.ranking.length), 'activity')}</div>
        <div class="grid grid-2">
          <div class="card"><div class="card-head"><div><h3>Em serviço agora</h3></div></div><div class="card-body">
            ${d.onDuty.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Membro</th><th>Equipe</th><th>Desde</th><th></th></tr></thead><tbody>
              ${d.onDuty.map((s) => html`<tr><td>${s.name}</td><td class="muted">${s.team || '—'}</td><td class="nowrap">${fmtRelative(s.started_at)}</td>
                <td><button class="btn btn-ghost btn-sm" data-out="${s.user_id}">Tirar de serviço</button></td></tr>`)}</tbody></table></div>` : emptyState('Ninguém em serviço agora.', 'users')}
          </div></div>
          <div class="card"><div class="card-head"><div><h3>Ranking de horas</h3><p class="muted small">${RANGES[range]}</p></div></div><div class="card-body">
            ${d.ranking.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Equipe</th><th>Turnos</th><th>Horas</th></tr></thead><tbody>
              ${d.ranking.slice(0, 30).map((r, i) => html`<tr><td>${i + 1}</td><td>${r.name}</td><td class="muted">${r.team || '—'}</td><td>${r.sessions}</td><td><strong>${hrs(r.ms)}</strong></td></tr>`)}</tbody></table></div>` : emptyState('Ninguém bateu ponto nesse período.', 'clock')}
          </div></div></div>`);
    };
    $('#range', body).addEventListener('change', (e) => { range = e.target.value; load(); });
    $('#duty', body).addEventListener('click', async (e) => {
      const b = e.target.closest('[data-out]'); if (!b) return;
      if (!(await confirmDialog({ title: 'Tirar de serviço', message: 'Fechar o ponto desta pessoa agora?', confirmLabel: 'Tirar' }))) return;
      if (await withLoading(b, () => ctx.api.post(`${ctx.base}/duty/out`, { user_id: b.dataset.out }), { success: 'Ponto fechado' })) load();
    });
    ctx.on('duty:update', () => load());
    await load();
  }

  // ───── Equipes ─────
  async function teamsView() {
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Equipes</h3><p class="muted small">Cada equipe usa um cargo do Discord. Quem tem o cargo faz parte da equipe.</p></div>
      <button class="btn btn-primary" id="new">${ic('plus')} Nova equipe</button></div><div class="card-body" id="list"></div></div>`);
    let data;
    const load = async () => {
      data = await ctx.api.get(`${ctx.base}/teams${qs({ range })}`);
      const list = $('#list', body);
      if (!data.teams.length) { list.innerHTML = String(emptyState('Nenhuma equipe ainda. Crie a primeira, por exemplo "Polícia", "Mecânicos" ou "Moderação".', 'users')); return; }
      list.innerHTML = String(html`<div class="grid grid-2">${data.teams.map((t) => html`<div class="card"><div class="card-body">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><strong style="font-size:16px">${t.emoji || ''} ${t.name}</strong>
          <div class="muted small">${t.roleName ? `Cargo @${t.roleName}` : 'Sem cargo'}${t.leaderName ? ` · Líder: ${t.leaderName}` : ''}</div>
          ${t.description ? html`<div class="small" style="margin-top:6px">${t.description}</div>` : ''}</div>
          <div class="btn-group"><button class="btn btn-ghost btn-sm" data-edit="${t.id}">${ic('edit')}</button><button class="btn btn-ghost btn-sm" data-del="${t.id}">${ic('trash')}</button></div></div>
        <div style="display:flex;gap:18px;margin:12px 0" class="small"><span><strong>${t.members.length}</strong> membro(s)</span><span><strong>${t.onDuty}</strong> em serviço</span><span><strong>${hrs(t.totalMs)}</strong> em ${RANGES[range].toLowerCase()}</span></div>
        ${t.members.length ? html`<div class="table-wrap"><table class="table"><tbody>${t.members.slice(0, 12).map((m) => html`<tr><td>${m.onDuty ? '🟢' : '⚪'} ${m.name}</td><td class="muted" style="text-align:right">${hrs(m.ms)}</td></tr>`)}</tbody></table></div>
          ${t.members.length > 12 ? html`<div class="muted small" style="margin-top:6px">… e mais ${t.members.length - 12}.</div>` : ''}` : html`<div class="muted small">${t.role_id ? 'Ninguém com esse cargo.' : 'Escolha um cargo para ver os membros.'}</div>`}
      </div></div>`)}</div>`);
    };
    $('#list', body).addEventListener('click', async (e) => {
      const ed = e.target.closest('[data-edit]'); const del = e.target.closest('[data-del]');
      if (ed) teamDialog(data.teams.find((t) => t.id === Number(ed.dataset.edit)), load);
      if (del && await confirmDialog({ title: 'Apagar equipe', message: 'Apagar esta equipe? O cargo e as horas continuam.', confirmLabel: 'Apagar', danger: true })) {
        if (await withLoading(del, () => ctx.api.del(`${ctx.base}/teams/${del.dataset.del}`), { success: 'Equipe apagada' })) load();
      }
    });
    $('#new', body).addEventListener('click', () => teamDialog(null, load));
    await load();
  }

  async function teamDialog(team, reload) {
    const m = modal({
      title: team ? 'Editar equipe' : 'Nova equipe',
      body: html`<div class="grid grid-2"><div class="field"><label>Nome</label><input class="input" id="t-name" maxlength="60" value="${team?.name || ''}" placeholder="Ex.: Polícia"></div>
        <div class="field"><label>Emoji (opcional)</label><input class="input" id="t-emoji" maxlength="64" value="${team?.emoji || ''}" placeholder="🚓"></div></div>
        <div class="field"><label>Cargo da equipe</label><div id="t-role"></div></div>
        <div class="field"><label>Líder (opcional)</label><div id="t-leader"></div>${team?.leaderName ? html`<div class="help">Atual: ${team.leaderName}. Busque outro para trocar.</div>` : ''}</div>
        <div class="field"><label>Descrição (opcional)</label><input class="input" id="t-desc" maxlength="300" value="${team?.description || ''}"></div>`,
      actions: [{ label: 'Cancelar' }, { label: 'Salvar', class: 'btn-primary', onClick: async ({ button, close }) => {
        const data = { name: $('#t-name', m.root).value.trim(), emoji: $('#t-emoji', m.root).value.trim(), role_id: pick.role.getValue() || null, leader_id: pick.leader.getValue() || team?.leader_id || null, description: $('#t-desc', m.root).value.trim() };
        if (!data.name) return notify.warning('Dê um nome para a equipe');
        const r = await withLoading(button, () => (team ? ctx.api.put(`${ctx.base}/teams/${team.id}`, data) : ctx.api.post(`${ctx.base}/teams`, data)), { success: 'Equipe salva' });
        if (r) { close(); reload(); }
      } }],
    });
    const pick = { role: mount(m.root, '#t-role', await rolePicker(ctx, team?.role_id || null, { multiple: false, placeholder: 'Escolha o cargo' })), leader: memberSearch(ctx) };
    $('#t-leader', m.root).replaceWith(pick.leader.el);
  }

  // ───── Histórico ─────
  async function historyView() {
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Histórico de turnos</h3></div><div id="who" style="min-width:280px"></div></div><div class="card-body" id="hist"></div></div>`);
    let page = 1; let user = null;
    const search = memberSearch(ctx, { onSelect: (id) => { user = id; page = 1; load(); } });
    $('#who', body).replaceWith(search.el);
    const load = async () => {
      const d = await ctx.api.get(`${ctx.base}/teams/history${qs({ page, user })}`);
      const box = $('#hist', body);
      if (!d.rows.length) { box.innerHTML = String(emptyState('Nenhum turno registrado.', 'clock')); return; }
      box.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Membro</th><th>Entrou</th><th>Saiu</th><th>Tempo</th><th>Observação</th></tr></thead><tbody>
        ${d.rows.map((s) => html`<tr><td>${s.user_tag || s.user_id}</td><td class="nowrap">${fmtDate(s.started_at)}</td><td class="nowrap">${s.ended_at ? fmtDate(s.ended_at) : html`<span class="badge success">Em serviço</span>`}</td>
          <td><strong>${hrs((s.ended_at || Date.now()) - s.started_at)}</strong></td><td class="muted small">${s.ended_by ? `Fechado por ${s.ended_by}` : ''}</td></tr>`)}</tbody></table></div><div id="pg"></div>`);
      $('#pg', box).replaceWith(pager(d, (p) => { page = p; load(); }));
    };
    await load();
  }

  // ───── Configurar e publicar ─────
  async function setupView() {
    const [s, st] = await Promise.all([ctx.settings('teams'), ctx.api.get(`${ctx.base}/teams`)]);
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Quem pode bater ponto</h3><p class="muted small">Deixe vazio para liberar para todo mundo.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Quem pode bater ponto</label><div id="allowedRoles"></div></div>
        <div class="field"><label>Gerência</label><div id="managerRoles"></div><span class="help">Vê as horas de todos com /ponto horas.</span></div>
        <div class="field"><label>Cargo enquanto estiver em serviço (opcional)</label><div id="onDutyRole"></div><span class="help">O bot dá ao entrar e tira ao sair.</span></div>
        <div class="field"><label>Canal de registros</label><div id="logChannel"></div><span class="help">Cada entrada e saída aparece aqui.</span></div>
        <div class="field"><label>Fechar sozinho depois de (horas)</label><input class="input" id="maxHours" type="number" min="0" max="48" value="${s.maxHours}"><span class="help">Para quem esquece de sair. 0 = nunca.</span></div></div>
      ${toggleRow('showOnDuty', s.showOnDuty, 'Mostrar quem está em serviço na mensagem', 'A mensagem no Discord mostra a lista atualizada.')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Mensagem do bate-ponto</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar mensagem' : 'Publicar mensagem'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px"><div class="field"><label>Canal</label><div id="panelChannel"></div></div></div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = {
      allowedRoles: mount(body, '#allowedRoles', await rolePicker(ctx, s.allowedRoles)),
      managerRoles: mount(body, '#managerRoles', await rolePicker(ctx, s.managerRoles)),
      onDutyRole: mount(body, '#onDutyRole', await rolePicker(ctx, s.onDutyRole, { multiple: false, manageableOnly: true, placeholder: 'Nenhum' })),
      logChannel: mount(body, '#logChannel', await channelPicker(ctx, s.logChannel)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
    };
    const editor = await editorFor(ctx, s.panel, { showButtons: false, extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn success">🟢 Entrar em serviço</span><span class="dc-btn danger">🔴 Sair de serviço</span><span class="dc-btn">⏱️ Minhas horas</span></div>` });
    $('#editor', body).appendChild(editor.el);
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || (Array.isArray(s[k]) ? [] : null)])),
      maxHours: Math.max(0, Math.min(48, Number($('#maxHours', body).value) || 0)), showOnDuty: $('[name=showOnDuty]', body).checked, panel: editor.getValue(),
    });
    $('#save', body).addEventListener('click', async (e) => { if (await withLoading(e.currentTarget, () => ctx.saveSettings('teams', collect()), { success: 'Bate-ponto salvo' })) setupView(); });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da mensagem.');
      if (!(await withLoading(btn, () => ctx.saveSettings('teams', collect())))) return;
      if (ctx.guild.features?.teams !== true && await confirmDialog({ title: 'Ligar o bate-ponto?', message: 'O bate-ponto está desligado. Quer ligar agora? Desligado, os botões não funcionam.', confirmLabel: 'Ligar' })) {
        await ctx.saveSettings('modules', { teams: true }); await ctx.refreshGuild(); drawSwitch();
      }
      if (await withLoading(btn, () => ctx.api.post(`${ctx.base}/duty/publish`), { success: 'Mensagem publicada no Discord' })) setupView();
    });
  }

  const views = { duty: dutyView, teams: teamsView, history: historyView, setup: setupView };
  const run = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'duty', label: 'Em serviço e ranking' }, { id: 'teams', label: 'Equipes' }, { id: 'history', label: 'Histórico' }, { id: 'setup', label: 'Configurar e publicar' }], 'duty', run));
  await run('duty');
}
