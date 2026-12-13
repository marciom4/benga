import { html, ic, $, avatar, fmtDate, fmtNumber, fmtRelative, emptyState, copyText, notify, debounce, modal, withLoading } from '../ui.js';
import { pageHead } from '../components/common.js';

export async function render(root, ctx) {
  ctx.setTitle('Servidores do bot', 'Donos do bot');
  const data = await ctx.api.get('/system/guilds');
  root.innerHTML = String(html`${pageHead('Servidores do bot', 'Todos os servidores em que o bot está, mesmo os que você não participa. Visível só para os donos do bot.')}
    <div class="grid grid-3" style="margin-bottom:18px">
      <div class="card stat"><div class="stat-icon">${ic('server')}</div><div class="label">Servidores</div><div class="value">${fmtNumber(data.total)}</div></div>
      <div class="card stat"><div class="stat-icon success">${ic('users')}</div><div class="label">Membros no total</div><div class="value">${fmtNumber(data.members)}</div></div>
      <div class="card stat"><div class="stat-icon warning">${ic('eye')}</div><div class="label">Em que você não está</div><div class="value">${fmtNumber(data.guilds.filter((g) => !g.youAreMember).length)}</div></div>
    </div>
    <div class="card"><div class="card-head"><input class="input" id="search" placeholder="Buscar por nome ou ID" style="width:280px"></div><div class="card-body" id="table"></div></div>`);

  const table = $('#table', root);
  const draw = (term = '') => {
    const t = term.toLowerCase();
    const rows = data.guilds.filter((g) => !t || g.name.toLowerCase().includes(t) || g.id.includes(t));
    if (!rows.length) { table.innerHTML = String(emptyState(data.total ? 'Nenhum servidor encontrado.' : 'O bot não está em nenhum servidor.', 'server')); return; }
    const multi = new Set(data.guilds.map((g) => g.botId || 'main')).size > 1;
    table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Servidor</th>${multi ? html`<th>Bot</th>` : ''}<th>Membros</th><th>Dono do servidor</th><th>Bot entrou</th><th>Você</th><th></th></tr></thead><tbody>
      ${rows.map((g) => html`<tr>
        <td><div style="display:flex;align-items:center;gap:10px">${avatar(g.icon, g.name, 'avatar square')}<div><strong>${g.name}</strong><div class="subtle small mono">${g.id}</div></div></div></td>
        ${multi ? html`<td>${g.botName || '—'}${g.botId === 'main' ? html` <span class="badge">principal</span>` : ''}</td>` : ''}
        <td>${fmtNumber(g.memberCount)}</td>
        <td>${g.ownerName || '—'}<div class="subtle small mono">${g.ownerId}</div></td>
        <td title="${fmtDate(g.joinedAt)}">${fmtRelative(g.joinedAt)}${g.botAdmin ? '' : html`<div><span class="badge warning" title="O bot não tem permissão de Administrador neste servidor">Sem admin</span></div>`}</td>
        <td>${g.youCanManage ? html`<span class="badge success">Administra</span>` : g.youAreMember ? html`<span class="badge info">Membro</span>` : html`<span class="badge">Não está</span>`}</td>
        <td class="actions"><button class="btn btn-ghost btn-xs" data-copy="${g.id}" title="Copiar ID">${ic('copy')}</button>
          ${g.youCanManage ? html`<a class="btn btn-ghost btn-xs" href="/dashboard/${g.id}" data-link>${ic('external')} Abrir painel</a>` : ''}
          <button class="btn btn-danger btn-xs" data-leave="${g.id}" title="Tirar o bot deste servidor">${ic('logout')} Remover bot</button></td></tr>`)}
    </tbody></table></div>`);
  };
  const leave = (g) => {
    const m = modal({
      title: `Remover o bot de "${g.name}"`,
      body: html`<p style="margin-top:0">O bot vai sair do servidor <strong>${g.name}</strong> (${fmtNumber(g.memberCount)} membros). Para voltar, alguém com permissão precisa convidá-lo de novo.</p>
        <p class="subtle small">As configurações desse servidor ficam guardadas no banco e voltam a valer se o bot for convidado de novo.</p>
        <div class="field"><label>Digite o nome do servidor para confirmar</label><input class="input" id="confirm" autocomplete="off" placeholder="${g.name}"></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Remover bot', class: 'btn-danger',
        onClick: async ({ button, close }) => {
          const typed = $('#confirm', m.root).value.trim();
          if (typed !== g.name.trim()) return notify.warning('O nome digitado não confere');
          const res = await withLoading(button, () => ctx.api.post(`/system/guilds/${g.id}/leave`, { confirm: typed }), { success: `O bot saiu de ${g.name}` });
          if (res) {
            close();
            render(root, ctx);
          }
          return null;
        },
      }],
    });
    setTimeout(() => $('#confirm', m.root)?.focus(), 50);
  };
  table.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (b) { await copyText(b.dataset.copy); notify.success('ID copiado'); }
    const l = e.target.closest('[data-leave]');
    if (l) leave(data.guilds.find((g) => g.id === l.dataset.leave));
  });
  $('#search', root).addEventListener('input', debounce((e) => draw(e.target.value.trim())));
  draw();
}
