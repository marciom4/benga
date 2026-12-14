import { html, ic, fmtNumber, fmtRelative, fmtDuration, el, $, emptyState, debounce } from '../ui.js';
import { pageHead } from '../components/common.js';
import { lineChart, barChart, doughnutChart } from '../components/charts.js';

const LOG_ICONS = { memberJoin: '📥', memberLeave: '📤', messageDelete: '🗑️', messageUpdate: '✏️', memberRoles: '🎭', memberNickname: '🏷️', channelCreate: '➕', channelDelete: '➖', ban: '🔨', kick: '👢', warn: '⚠️', moderation: '🛡️', tickets: '🎫', registration: '📝', suggestions: '💡', admin: '⚙️' };
const FEATURE_LABEL = { tickets: 'Tickets', registration: 'Registro', suggestions: 'Sugestões', moderation: 'Moderação', logs: 'Logs', welcome: 'Boas-vindas', autoroles: 'Cargos automáticos', rolePanels: 'Painéis de cargos', tempRoles: 'Cargos temporários', prefixCommands: 'Comandos por prefixo' };

const sum = (series, key) => series.reduce((n, r) => n + (r[key] || 0), 0);
const card = (label, value, hint, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${value}</div><div class="hint">${hint}</div></div>`;

export async function render(root, ctx) {
  const charts = [];
  ctx.onCleanup(() => charts.forEach((c) => c?.destroy()));

  const draw = async () => {
    const d = await ctx.api.get(`${ctx.base}/overview`);
    charts.splice(0).forEach((c) => c?.destroy());
    const s = d.series;
    const t = d.tickets;
    root.innerHTML = String(html`${pageHead(`Olá! Aqui está o resumo de ${d.guild.name}`, 'Estatísticas atualizadas automaticamente em tempo real.', html`<a class="btn btn-ghost" href="/dashboard/${ctx.guildId}/settings" data-link>${ic('settings')} Configurações</a>`)}
      <div class="grid grid-4">
        ${card('Membros', fmtNumber(d.guild.memberCount), `+${sum(s, 'joins')} / -${sum(s, 'leaves')} em 14 dias`, 'users')}
        ${card('Mensagens (14 dias)', fmtNumber(sum(s, 'messages')), `${fmtNumber(d.totals.messages)} no total`, 'message', 'info')}
        ${t ? card('Tickets abertos', fmtNumber(t.open || 0), `${fmtNumber(t.total || 0)} no total${t.avgRating ? ` • ⭐ ${Number(t.avgRating).toFixed(1)}` : ''}`, 'ticket', 'warning') : card('Comandos (14 dias)', fmtNumber(sum(s, 'commands')), `${fmtNumber(d.totals.commands)} no total`, 'zap', 'warning')}
        ${d.registrations ? card('Registros pendentes', fmtNumber(d.registrations.pending || 0), `${fmtNumber(d.registrations.approved || 0)} aprovados`, 'clipboard', 'success') : card('Ações de moderação', fmtNumber(d.totals.mod_actions), 'no total', 'shield', 'danger')}
      </div>
      <div class="grid grid-3" style="margin-top:18px">
        <div class="card span-2"><div class="card-head"><div><h3>Atividade do servidor</h3><p>Mensagens, entradas e saídas — últimos 14 dias</p></div></div><div class="card-body"><div class="chart-wrap"><canvas id="c-activity"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>Atividade recente</h3><p>Ao vivo</p></div><span class="status-dot on"></span></div><div class="card-body" style="max-height:330px;overflow:auto" id="feed"></div></div>
      </div>
      <div class="grid grid-3" style="margin-top:18px">
        <div class="card span-2"><div class="card-head"><div><h3>Tickets, registros e moderação</h3><p>Últimos 14 dias</p></div></div><div class="card-body"><div class="chart-wrap sm"><canvas id="c-ops"></canvas></div></div></div>
        <div class="card"><div class="card-head"><div><h3>${t ? 'Tickets por categoria' : 'Módulos'}</h3></div></div><div class="card-body">${t ? (t.byCategory?.length ? html`<div class="chart-wrap sm"><canvas id="c-cat"></canvas></div>` : emptyState('Nenhum ticket aberto ainda.', 'ticket')) : html`<div class="list" id="modules"></div>`}</div></div>
      </div>
      ${t ? html`<div class="grid grid-3" style="margin-top:18px">
        <div class="card stat"><div class="label">Tempo médio de atendimento</div><div class="value">${fmtDuration(t.avgDuration)}</div></div>
        <div class="card stat"><div class="label">Avaliações recebidas</div><div class="value">${fmtNumber(t.ratings || 0)}</div><div class="hint">${t.avgRating ? `Média ${Number(t.avgRating).toFixed(2)} / 5` : 'Sem avaliações'}</div></div>
        <div class="card"><div class="card-head"><h3>Módulos</h3></div><div class="card-body"><div class="list" id="modules"></div></div></div>
      </div>` : ''}`);

    charts.push(lineChart($('#c-activity', root), s, [
      { key: 'messages', label: 'Mensagens', color: '#22c55e' }, { key: 'joins', label: 'Entradas', color: '#38bdf8' }, { key: 'leaves', label: 'Saídas', color: '#ef4444' },
    ]));
    charts.push(barChart($('#c-ops', root), s, [
      { key: 'tickets_opened', label: 'Tickets', color: '#22c55e' }, { key: 'registrations', label: 'Registros', color: '#38bdf8' },
      { key: 'suggestions', label: 'Sugestões', color: '#ec4899' }, { key: 'mod_actions', label: 'Moderação', color: '#f59e0b' },
    ]));
    if (t && t.byCategory?.length) charts.push(doughnutChart($('#c-cat', root), t.byCategory.map((c) => c.name || '—'), t.byCategory.map((c) => c.count)));

    const modules = $('#modules', root);
    if (modules) {
      modules.innerHTML = Object.entries(d.features).map(([k, on]) => String(html`<div class="list-item" style="padding:8px 0"><span>${ctx.guild?.meta?.featureModules?.[k] || FEATURE_LABEL[k] || k}</span><span class="badge ${on ? 'success' : ''}" style="margin-left:auto">${on ? 'Ativo' : 'Inativo'}</span></div>`)).join('');
    }
    const feed = $('#feed', root);
    if (d.recentLogs?.length) {
      feed.innerHTML = d.recentLogs.map((l) => String(feedItem(l))).join('');
    } else {
      feed.innerHTML = String(emptyState(ctx.can('logs') ? 'Nenhum evento ainda.' : 'Sem acesso aos logs.', 'activity'));
    }
  };

  const feedItem = (l) => html`<div class="feed-item"><div class="ico">${LOG_ICONS[l.type] || '•'}</div><div style="min-width:0"><div class="small truncate">${l.summary || l.type}</div><div class="subtle small">${fmtRelative(l.created_at)}</div></div></div>`;

  await draw();
  const redraw = debounce(draw, 1500);
  ctx.on('guild:activity', redraw);
  ctx.on('log:new', (l) => {
    const feed = $('#feed', root);
    if (!feed) return;
    feed.querySelector('.empty')?.remove();
    feed.prepend(el(String(feedItem(l))));
    while (feed.children.length > 30) feed.lastElementChild.remove();
  });
}
