import { html, ic, $, notify, fmtNumber, fmtDate, emptyState, avatar } from '../ui.js';
import { pageHead, tabs, rolePicker, mount } from '../components/common.js';
import { lineChart, barChart, doughnutChart } from '../components/charts.js';
import { qs } from '../api.js';

const fmtMin = (m) => (!m ? '0 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
const person = (p) => html`<div class="user-cell">${avatar(p.avatar, p.name || p.user_id)}<div><strong>${p.name || 'Saiu do servidor'}</strong><div class="muted small mono">${p.username || p.user_id}</div></div></div>`;
const periodSelect = (value, withAll = false) => html`<select class="select" id="days" style="width:auto">
  ${[[7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], ...(withAll ? [[0, 'Desde o início']] : [])].map(([v, l]) => html`<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`)}</select>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Atividade e convites', 'Como o servidor está se movimentando: mensagens, entradas, tempo em call da equipe e quem está trazendo gente.')}
    <div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const charts = [];
  const clearCharts = () => charts.splice(0).forEach((c) => c?.destroy());
  ctx.onCleanup(clearCharts);

  async function overview(days = 30) {
    clearCharts();
    const d = await ctx.api.get(`${ctx.base}/activity/summary${qs({ days })}`);
    const net = d.totals.joins - d.totals.leaves;
    const stat = (icon, label, value, hint = '') => html`<div class="card stat"><div class="stat-icon">${ic(icon)}</div><div class="label">${label}</div><div class="value">${value}</div>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>`;
    const SOURCE = { convite: 'Convite de membro', vanity: 'Link personalizado', desconhecido: 'Não deu para saber' };
    body.innerHTML = String(html`<div class="card-head" style="padding:0 0 14px"><div></div>${periodSelect(days)}</div>
      <div class="grid grid-4">
        ${stat('message', 'Mensagens', fmtNumber(d.totals.messages), `${fmtNumber(Math.round(d.totals.messages / d.days))} por dia`)}
        ${stat('users', 'Entraram / saíram', `${fmtNumber(d.totals.joins)} / ${fmtNumber(d.totals.leaves)}`, `${net >= 0 ? '+' : ''}${fmtNumber(net)} no período · ${fmtNumber(d.memberCount)} membros`)}
        ${stat('clock', 'Tempo em call', fmtMin(d.totals.voice_minutes), 'soma de todos os membros')}
        ${stat('zap', 'Comandos usados', fmtNumber(d.totals.commands))}
      </div>
      <div class="grid grid-2" style="margin-top:18px">
        <div class="card"><div class="card-head"><div><h3>Mensagens por dia</h3></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-msg"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>Entradas e saídas</h3></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-join"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>Tempo em call por dia (minutos)</h3></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-voice"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>Como as pessoas entraram</h3></div></div><div class="card-body">${d.sources.length ? html`<div class="chart-wrap sm"><canvas id="c-src"></canvas></div>` : emptyState('Ainda sem dados. Ligue "Rastreio de convites" em Configurações → Módulos.', 'users')}</div></div>
      </div>`);
    charts.push(lineChart($('#c-msg', body), d.series, [{ key: 'messages', label: 'Mensagens', color: (getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#22c55e') }]));
    charts.push(barChart($('#c-join', body), d.series, [{ key: 'joins', label: 'Entradas', color: '#38bdf8' }, { key: 'leaves', label: 'Saídas', color: '#ef4444' }]));
    charts.push(lineChart($('#c-voice', body), d.series, [{ key: 'voice_minutes', label: 'Minutos em call', color: '#a3e635' }]));
    if (d.sources.length) charts.push(doughnutChart($('#c-src', body), d.sources.map((s) => SOURCE[s.source] || s.source), d.sources.map((s) => s.c)));
    $('#days', body).addEventListener('change', (e) => overview(Number(e.target.value)).catch((err) => notify.error('Erro', err.message)));
  }

  async function voice() {
    let days = 7;
    let role = null;
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Tempo em call</h3><p class="muted small">Conta quem está em call sem estar com o som desligado (ensurdecido). Escolha um cargo para ver o relatório da equipe, incluindo quem não entrou.</p></div>
      <div class="btn-group"><div id="role" style="min-width:220px"></div>${periodSelect(days)}</div></div><div class="card-body" id="list"></div></div>`);
    const picker = mount(body, '#role', await rolePicker(ctx, null, { multiple: false, placeholder: 'Todos os membros', onChange: (v) => { role = v || null; load(); } }));
    const load = async () => {
      const d = await ctx.api.get(`${ctx.base}/activity/voice${qs({ days, role })}`);
      const list = $('#list', body);
      if (!d.rows.length) { list.innerHTML = String(emptyState(role ? 'Ninguém tem esse cargo.' : 'Ninguém ficou em call nesse período.', 'clock')); return; }
      const max = Math.max(1, ...d.rows.map((r) => r.minutes));
      list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Tempo</th><th style="width:40%"></th><th>Média por dia</th></tr></thead><tbody>
        ${d.rows.map((r, i) => html`<tr><td><strong>${i + 1}</strong></td><td>${person(r)}</td><td class="nowrap">${r.minutes ? fmtMin(r.minutes) : html`<span class="badge danger">sem call</span>`}</td>
          <td><div class="progress"><div style="width:${Math.round((r.minutes / max) * 100)}%"></div></div></td><td class="nowrap muted">${fmtMin(Math.round(r.minutes / d.days))}</td></tr>`)}</tbody></table></div>`);
    };
    void picker;
    $('#days', body).addEventListener('change', (e) => { days = Number(e.target.value); load(); });
    await load();
  }

  async function invites() {
    let days = 0;
    body.innerHTML = String(html`<div id="warn"></div><div class="grid grid-2">
      <div class="card"><div class="card-head"><div><h3>Quem mais convidou</h3><p class="muted small">Válido = ainda está no servidor e a conta não é nova. Comando: <span class="kbd">/convites</span></p></div>${periodSelect(days, true)}</div><div class="card-body" id="top"></div></div>
      <div class="card"><div class="card-head"><div><h3>Últimas entradas</h3></div></div><div class="card-body" id="recent"></div></div></div>`);
    const load = async () => {
      const d = await ctx.api.get(`${ctx.base}/activity/invites${qs({ days })}`);
      $('#warn', body).innerHTML = String(!d.enabled ? html`<div class="callout warning" style="margin-bottom:16px">O módulo <strong>Rastreio de convites</strong> está desligado. Ligue em Configurações → Módulos.</div>`
        : !d.canTrack ? html`<div class="callout danger" style="margin-bottom:16px">O bot precisa da permissão "Gerenciar servidor" para ver os convites. Sem ela, ninguém aparece como convidado.</div>` : '');
      $('#top', body).innerHTML = String(d.rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Válidos</th><th>Saíram</th><th>Contas novas</th></tr></thead><tbody>
        ${d.rows.map((r, i) => html`<tr><td><strong>${i + 1}</strong></td><td>${person(r)}</td><td><span class="badge success">${r.valid}</span></td><td>${r.left}</td><td>${r.fake}</td></tr>`)}</tbody></table></div>`
        : emptyState('Ninguém convidou ninguém nesse período.', 'users'));
      $('#recent', body).innerHTML = String(d.recent.length ? html`<div class="list">${d.recent.map((r) => html`<div class="list-item" style="display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
          <div>${person(r.user)}</div><div style="text-align:right"><div class="small">${r.inviter ? html`convite de <strong>${r.inviter.name || r.inviter.user_id}</strong>` : r.code === 'vanity' ? 'link personalizado' : html`<span class="muted">origem desconhecida</span>`}
          ${r.fake ? html` <span class="badge warning">conta nova</span>` : ''}${r.left_at ? html` <span class="badge">saiu</span>` : ''}</div><div class="muted small">${fmtDate(r.joined_at)}</div></div></div>`)}</div>`
        : emptyState('Ninguém entrou desde que o rastreio foi ligado.', 'users'));
    };
    $('#days', body).addEventListener('change', (e) => { days = Number(e.target.value); load(); });
    ctx.on('member:join', () => load());
    await load();
  }

  const views = { overview: () => overview(30), voice, invites };
  const show = (id) => { clearCharts(); return views[id]().catch((err) => notify.error('Erro', err.message)); };
  $('#tabs', root).replaceWith(tabs([{ id: 'overview', label: 'Resumo' }, { id: 'voice', label: 'Tempo em call' }, { id: 'invites', label: 'Convites' }], 'overview', show));
  await show('overview');
}
