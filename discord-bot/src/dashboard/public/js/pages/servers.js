import { html, ic, avatar, fmtNumber, withLoading, emptyState, $ } from '../ui.js';
import { pageHead } from '../components/common.js';

export async function render(root, ctx) {
  ctx.setTitle('Servidores', 'Início');
  root.innerHTML = String(html`${pageHead('Seus servidores', 'Selecione um servidor para gerenciar. Apenas servidores onde você tem permissão aparecem aqui.', html`<button class="btn btn-ghost" id="refresh">${ic('refresh')} Atualizar lista</button>`)}<div id="list"></div>`);

  const draw = ({ guilds }) => {
    const list = $('#list', root);
    if (!guilds.length) {
      list.innerHTML = String(html`<div class="card">${emptyState('Nenhum servidor encontrado. Você precisa ter a permissão "Gerenciar servidor" ou um cargo autorizado no painel.', 'server')}</div>`);
      return;
    }
    list.innerHTML = String(html`<div class="server-grid">${guilds.map((g) => html`<div class="card server-card">
      <div class="top">${avatar(g.icon, g.name, 'avatar')}<div style="min-width:0"><div class="truncate" style="font-weight:650;font-size:15px">${g.name}</div>
        <div class="subtle small">${g.botPresent ? html`${fmtNumber(g.memberCount)} membros` : 'Bot não adicionado'}</div></div></div>
      <div style="display:flex;gap:8px;align-items:center">
        ${g.botPresent ? html`<span class="badge success">Ativo</span>${g.full ? html`<span class="badge primary">Administrador</span>` : html`<span class="badge">Acesso parcial</span>`}` : html`<span class="badge">Convite pendente</span>`}
      </div>
      ${g.botPresent ? html`<a class="btn btn-primary" href="/dashboard/${g.id}" data-link>${ic('settings')} Gerenciar</a>` : html`<a class="btn btn-ghost" href="${g.inviteUrl}" target="_blank" rel="noopener">${ic('plus')} Adicionar bot</a>`}
    </div>`)}</div>`);
  };

  draw(await ctx.api.get('/guilds'));
  $('#refresh', root).addEventListener('click', (e) => withLoading(e.currentTarget, async () => draw(await ctx.api.post('/guilds/refresh')), { success: 'Lista atualizada' }));
}
