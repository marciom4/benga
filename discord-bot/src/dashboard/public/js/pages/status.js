import { html, ic, fmtNumber, fmtDuration, $ } from '../ui.js';
import { pageHead } from '../components/common.js';
import { lineChart } from '../components/charts.js';

const stat = (label, id, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value" id="${id}">—</div></div>`;

export async function render(root, ctx) {
  ctx.setTitle('Status do bot', 'Início');
  const data = await ctx.api.get('/bot/status');
  root.innerHTML = String(html`${pageHead('Status do bot', 'Informações globais atualizadas em tempo real.')}
    <div class="grid grid-4">
      ${stat('Status', 's-status', 'bot', 'success')}${stat('Servidores', 's-guilds', 'server')}${stat('Usuários', 's-users', 'users', 'info')}${stat('Tickets (total)', 's-tickets', 'ticket', 'warning')}
    </div>
    <div class="grid grid-3" style="margin-top:18px">
      <div class="card span-2"><div class="card-head"><div><h3>Atividade global</h3><p>Últimos 14 dias, todos os servidores</p></div></div><div class="card-body"><div class="chart-wrap"><canvas id="chart"></canvas></div></div></div>
      <div class="card"><div class="card-head"><h3>Detalhes</h3></div><div class="card-body"><div class="list" id="details"></div></div></div>
    </div>`);

  const paint = (s) => {
    $('#s-status', root).innerHTML = String(html`<span style="display:flex;align-items:center;gap:10px"><span class="status-dot ${s.online ? 'on' : 'off'}"></span>${s.online ? 'Online' : 'Offline'}</span>`);
    $('#s-guilds', root).textContent = fmtNumber(s.guilds);
    $('#s-users', root).textContent = fmtNumber(s.users);
    $('#details', root).innerHTML = String(html`
      <div class="list-item"><span class="muted">Conta</span><span style="margin-left:auto">${s.tag || '—'}</span></div>
      <div class="list-item"><span class="muted">Latência</span><span style="margin-left:auto">${s.ping ?? '—'} ms</span></div>
      <div class="list-item"><span class="muted">Online há</span><span style="margin-left:auto">${fmtDuration(s.uptime)}</span></div>
      <div class="list-item"><span class="muted">Comandos</span><span style="margin-left:auto">${s.commands}</span></div>
      <div class="list-item"><span class="muted">Memória</span><span style="margin-left:auto">${s.memory} MB</span></div>
      ${data.dashboardUsers !== undefined ? html`<div class="list-item"><span class="muted">Usuários do painel</span><span style="margin-left:auto">${data.dashboardUsers}</span></div>` : ''}`);
  };
  paint(data);
  $('#s-tickets', root).textContent = fmtNumber(data.tickets);
  const chart = lineChart($('#chart', root), data.series, [
    { key: 'messages', label: 'Mensagens' }, { key: 'commands', label: 'Comandos' }, { key: 'joins', label: 'Entradas' }, { key: 'tickets_opened', label: 'Tickets' },
  ]);
  const onStatus = (e) => paint(e.detail);
  document.addEventListener('bot:status', onStatus);
  ctx.onCleanup(() => { document.removeEventListener('bot:status', onStatus); chart?.destroy(); });
}
