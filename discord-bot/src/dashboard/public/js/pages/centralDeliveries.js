import { html, ic, $, $$, emptyState, fmtDate, fmtRelative, withLoading, notify, confirmDialog, modal } from '../ui.js';
import { pageHead } from '../components/common.js';

const FILTERS = [['all', 'Todos'], ['active', 'Ativos'], ['waiting', 'Aguardando'], ['soon', 'Vencem em 7 dias'], ['expired', 'Vencidos'], ['paused', 'Pausados']];

export async function render(root, ctx) {
  ctx.setTitle('Bots entregues', 'Central');
  let filter = 'all';
  let rows = [];

  const match = (r) => ({
    all: true,
    active: r.status === 'active' && !r.paused,
    waiting: r.status === 'form' || r.status === 'invite',
    soon: r.status !== 'expired' && r.days_left !== null && r.days_left <= 7 && r.days_left >= 0,
    expired: r.status === 'expired',
    paused: r.paused,
  })[filter];

  const badge = (r) => {
    if (r.paused) return html`<span class="badge">Pausado</span>`;
    if (r.status === 'active') return html`<span class="badge success">Ativo</span>`;
    if (r.status === 'expired') return html`<span class="badge danger">Vencido</span>`;
    return html`<span class="badge warning">${r.status_label}</span>`;
  };

  function draw() {
    const list = rows.filter(match);
    const count = (f) => rows.filter((r) => { const old = filter; filter = f; const ok = match(r); filter = old; return ok; }).length;
    $('#body', root).innerHTML = String(html`
      <div class="grid grid-4" style="margin-bottom:16px">
        <div class="card stat"><div class="label">Ativos</div><div class="value">${count('active')}</div></div>
        <div class="card stat"><div class="label">Aguardando o cliente</div><div class="value">${count('waiting')}</div></div>
        <div class="card stat"><div class="label">Vencem em 7 dias</div><div class="value">${count('soon')}</div></div>
        <div class="card stat"><div class="label">Vencidos</div><div class="value">${count('expired')}</div></div>
      </div>
      <div class="fchips" style="margin-bottom:14px">${FILTERS.map(([id, label]) => html`<button class="fchip ${filter === id ? 'active' : ''}" data-f="${id}">${label}</button>`)}</div>
      <div class="card"><div class="card-body">${list.length ? html`<div class="table-wrap"><table class="table"><thead><tr>
        <th>Cliente</th><th>Bot</th><th>Plano</th><th>Servidor</th><th>Validade</th><th>Situação</th><th></th></tr></thead><tbody>
        ${list.map((r) => html`<tr>
          <td><strong>${r.user_tag || r.user_id}</strong>${r.username ? html`<div class="subtle small">login: ${r.username}</div>` : ''}</td>
          <td>${r.bot_name || html`<span class="muted">—</span>`}${r.last_error ? html`<div class="small" style="color:#f59e0b" title="${r.last_error}">⚠ visual não aplicado</div>` : ''}</td>
          <td>${r.plan_label}</td>
          <td>${r.guild_name ? html`${r.guild_name}<div class="subtle small">${r.guild_members} membros</div>` : r.target_guild_id ? html`<span class="muted">Bot saiu do servidor</span>` : html`<span class="muted">Ainda não adicionou</span>`}</td>
          <td class="nowrap">${r.expires_at ? html`${fmtDate(r.expires_at).split(',')[0]}<div class="subtle small">${r.days_left >= 0 ? `${r.days_left} dia(s)` : `venceu ${fmtRelative(r.expires_at)}`}</div>` : '—'}</td>
          <td>${badge(r)}</td>
          <td class="nowrap"><div class="btn-group">
            <button class="btn btn-ghost btn-sm" data-act="extend" data-id="${r.id}" title="Dar mais dias">${ic('plus')} 30 dias</button>
            <button class="btn btn-ghost btn-sm btn-icon" data-act="${r.paused ? 'resume' : 'pause'}" data-id="${r.id}" title="${r.paused ? 'Reativar' : 'Pausar o acesso'}">${ic(r.paused ? 'check' : 'lock')}</button>
            <button class="btn btn-ghost btn-sm btn-icon" data-act="reapply" data-id="${r.id}" title="Reaplicar nome, logo e banner">${ic('refresh')}</button>
            <button class="btn btn-ghost btn-sm btn-icon" data-act="password" data-id="${r.id}" title="Gerar nova senha">${ic('key')}</button>
          </div></td></tr>`)}</tbody></table></div>`
        : emptyState(rows.length ? 'Nenhum bot neste filtro.' : 'Nenhum bot entregue ainda. Quando alguém comprar um plano na loja, aparece aqui.', 'bot')}</div></div>`);

    $$('[data-f]', root).forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; draw(); }));
    $$('[data-act]', root).forEach((b) => b.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const { act, id } = btn.dataset;
      const r = rows.find((x) => String(x.id) === id);
      const ask = {
        extend: ['Dar mais 30 dias?', `O bot de ${r.user_tag} vai valer 30 dias a mais. O cliente é avisado na DM.`],
        pause: ['Pausar o acesso?', `Os recursos do bot de ${r.user_tag} param e ele não entra mais no painel, até você reativar.`],
        password: ['Gerar nova senha?', 'A senha antiga para de funcionar. A nova aparece na tela para você mandar ao cliente.'],
      }[act];
      if (ask && !(await confirmDialog({ title: ask[0], message: ask[1], confirmLabel: 'Confirmar', danger: act === 'pause' }))) return;
      await withLoading(btn, async () => {
        const res = await ctx.api.post(`/system/biz/deliveries/${id}/${act}`, act === 'extend' ? { days: 30 } : {});
        if (act === 'password') modal({ title: 'Nova senha', body: html`<p>Mande para o cliente:</p><div class="callout"><div>Usuário: <strong class="mono">${res.username}</strong></div><div>Senha: <strong class="mono">${res.password}</strong></div></div><p class="help">Ela não aparece de novo.</p>`, actions: [{ label: 'Fechar', class: 'btn-primary' }] });
        else notify.success({ extend: 'Mais 30 dias adicionados', pause: 'Acesso pausado', resume: 'Acesso reativado', reapply: 'Visual reaplicado' }[act]);
        await load();
      });
    }));
  }

  async function load() {
    rows = (await ctx.api.get('/system/biz/deliveries')).rows;
    draw();
  }

  root.innerHTML = String(html`${pageHead('Bots entregues', 'Cada plano vendido na loja vira um bot personalizado. Aqui você vê quem está ativo, quem ainda não terminou e quem está para vencer.')}<div id="body"></div>`);
  await load();
}
