import { html, $, notify, fmtDate, fmtRelative, pager, emptyState } from '../ui.js';
import { pageHead } from '../components/common.js';
import { qs } from '../api.js';

const ACTION_LABELS = {
  'settings.update': 'Configuração alterada',
  'message.send': 'Mensagem enviada', 'message.edit': 'Mensagem editada', 'message.delete': 'Mensagem excluída', 'message.dm': 'Mensagem privada enviada',
  'template.create': 'Modelo criado', 'template.update': 'Modelo atualizado', 'template.delete': 'Modelo excluído',
  'schedule.create': 'Envio agendado', 'schedule.cancel': 'Agendamento cancelado',
  'announcement.send': 'Anúncio publicado', 'announcement.schedule': 'Anúncio agendado',
  'permissions.set': 'Permissão do painel definida', 'permissions.remove': 'Permissão do painel removida',
  'registration.questions': 'Perguntas de registro alteradas', 'registration.publish': 'Painel de registro publicado',
  'registration.approved': 'Registro aprovado', 'registration.rejected': 'Registro reprovado',
  'suggestion.approved': 'Sugestão aprovada', 'suggestion.rejected': 'Sugestão recusada', 'suggestions.publish': 'Painel de sugestões publicado',
  'warning.remove': 'Advertência removida',
  'rolePanel.create': 'Painel de cargos criado', 'rolePanel.update': 'Painel de cargos atualizado', 'rolePanel.delete': 'Painel de cargos excluído', 'rolePanel.publish': 'Painel de cargos publicado',
  'tempRole.add': 'Cargo temporário atribuído', 'tempRole.remove': 'Cargo temporário removido',
};

const fmtValue = (v) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));
const hasValue = (v) => v !== null && v !== undefined;

export async function render(root, ctx) {
  const MODULES = ctx.guild.meta?.dashboardModules || {};
  let module = '';
  let page = 1;
  root.innerHTML = String(html`${pageHead('Auditoria', 'Quem alterou o quê, quando, com os valores anteriores e novos.')}
    <div class="card"><div class="card-head"><div class="btn-group"><select class="select" id="module" style="width:auto"><option value="">Todos os módulos</option>${Object.entries(MODULES).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select></div>
      <span class="pill"><span class="status-dot on"></span> Ao vivo</span></div><div class="card-body" id="table"></div></div>`);
  const table = $('#table', root);

  const load = async (p = 1) => {
    page = p;
    const data = await ctx.api.get(`${ctx.base}/audit${qs({ page: p, module })}`);
    if (!data.rows.length) { table.innerHTML = String(emptyState('Nenhuma alteração registrada.', 'history')); return; }
    table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Módulo</th><th>Item</th><th>Valor anterior</th><th>Novo valor</th></tr></thead><tbody>
      ${data.rows.map((r) => {
        const action = r.action.startsWith('moderation.') ? `Moderação: ${r.action.split('.')[1]}` : ACTION_LABELS[r.action] || r.action;
        return html`<tr><td class="nowrap">${fmtDate(r.created_at)}<div class="subtle small">${fmtRelative(r.created_at)}</div></td>
          <td><strong>${r.user_tag || '—'}</strong><div class="subtle small mono">${r.user_id || ''}</div></td><td>${action}</td><td><span class="badge">${MODULES[r.module] || r.module || '—'}</span></td>
          <td class="mono small">${r.key || '—'}</td>
          <td>${hasValue(r.old_value) ? html`<div class="diff old">${fmtValue(r.old_value)}</div>` : html`<span class="subtle">—</span>`}</td>
          <td>${hasValue(r.new_value) ? html`<div class="diff new">${fmtValue(r.new_value)}</div>` : html`<span class="subtle">—</span>`}</td></tr>`;
      })}
    </tbody></table></div><div id="pg"></div>`);
    $('#pg', table).appendChild(pager(data, load));
  };
  $('#module', root).addEventListener('change', (e) => { module = e.target.value; load(); });
  ctx.on('audit:new', () => { if (page === 1 && table.isConnected) load(1); });
  await load().catch((err) => notify.error('Erro', err.message));
}
