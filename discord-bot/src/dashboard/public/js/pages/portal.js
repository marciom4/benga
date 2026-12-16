import { html, ic, $, avatar, fmtDate, fmtNumber, emptyState, copyText, notify } from '../ui.js';
import { pageHead } from '../components/common.js';

export async function render(root, ctx) {
  const p = await ctx.api.get('/client/portal');
  const a = p.account;
  const name = a.display_name || a.username;
  let validity;
  if (!a.expires_at) validity = html`<span class="badge success">Sem vencimento</span>`;
  else if (a.expired) validity = html`<span class="badge danger">Vencido em ${fmtDate(a.expires_at).split(/[ ,]/)[0]}</span>`;
  else if (p.daysLeft <= 7) validity = html`<span class="badge warning">Vence em ${p.daysLeft} dia(s)</span>`;
  else validity = html`<span class="badge success">Em dia</span>`;

  root.innerHTML = String(html`${pageHead(`Olá, ${name}!`, 'Aqui estão os dados da sua compra e os servidores do seu bot.')}
    ${a.notice ? html`<div class="callout" style="margin-bottom:18px;white-space:pre-wrap">${ic('megaphone')} ${a.notice}</div>` : ''}
    ${a.expired ? html`<div class="callout warning" style="margin-bottom:18px">${ic('clock')} Seu plano venceu. Enquanto não for renovado, o gerenciamento dos servidores fica bloqueado. ${a.support ? html`Fale com o suporte: <strong>${a.support}</strong>` : 'Fale com quem vendeu o bot.'}</div>` : ''}
    <div class="grid grid-2" style="margin-bottom:18px">
      <div class="card"><div class="card-head"><div><h3>Sua compra</h3></div></div><div class="card-body"><div class="kv">
        <div><span>Usuário</span><strong>${a.username}</strong></div>
        <div><span>Plano</span>${a.plan || '—'}</div>
        <div><span>Validade</span><div>${a.expires_at ? html`${fmtDate(a.expires_at).split(/[ ,]/)[0]} ` : ''}${validity}</div></div>
        <div><span>Recursos</span>${p.allFeatures ? 'Todos os recursos' : (p.features || []).join(', ') || '—'}</div>
        <div><span>Suporte</span>${a.support ? (/^https?:\/\//i.test(a.support) ? html`<a href="${a.support}" target="_blank" rel="noopener">${a.support} ${ic('external')}</a>` : a.support) : '—'}</div>
      </div></div></div>
      <div class="card"><div class="card-head"><div><h3>Seu bot</h3></div></div><div class="card-body">
        ${p.bot ? html`<div style="display:flex;align-items:center;gap:14px;margin-bottom:16px">${avatar(p.bot.avatar, p.bot.name, 'avatar lg')}
            <div><strong style="font-size:16px">${p.bot.name}</strong><div>${p.bot.online ? html`<span class="badge success">Online${p.bot.ping != null ? ` • ${p.bot.ping} ms` : ''}</span>` : html`<span class="badge danger">Offline</span>`}</div></div></div>
          <div class="kv"><div><span>Servidores</span>${fmtNumber(p.guilds.length)}</div><div><span>Membros</span>${fmtNumber(p.guilds.reduce((n, g) => n + (g.memberCount || 0), 0))}</div></div>
          ${p.bot.inviteUrl ? html`<div class="btn-group" style="margin-top:16px"><a class="btn btn-primary" href="${p.bot.inviteUrl}" target="_blank" rel="noopener">${ic('plus')} Adicionar a um servidor</a>
            <button class="btn btn-ghost" id="copyInvite">${ic('copy')} Copiar convite</button></div>` : ''}`
        : html`<div class="muted">Nenhum bot foi ligado à sua conta ainda. Fale com o suporte.</div>`}
      </div></div>
    </div>
    <div class="card"><div class="card-head"><div><h3>Servidores do seu bot</h3><p>Clique em um servidor para configurar tickets, set, mensagens, IA e todo o resto.</p></div></div>
      <div class="card-body" id="guilds"></div></div>`);

  const list = $('#guilds', root);
  if (!p.guilds.length) {
    list.innerHTML = String(emptyState(p.bot?.online ? 'O bot ainda não está em nenhum servidor. Use "Adicionar a um servidor".' : 'O bot está offline no momento.', 'server'));
  } else {
    list.innerHTML = String(html`<div class="server-grid">${p.guilds.map((g) => html`<div class="card server-card">
      <div class="top">${avatar(g.icon, g.name, 'avatar')}<div style="min-width:0"><div class="truncate" style="font-weight:650;font-size:15px">${g.name}</div>
        <div class="subtle small">${fmtNumber(g.memberCount)} membros</div></div></div>
      ${p.active ? html`<a class="btn btn-primary" href="/dashboard/${g.id}" data-link>${ic('settings')} Gerenciar</a>` : html`<span class="btn btn-ghost" style="pointer-events:none;opacity:.6">${ic('lock')} Bloqueado</span>`}
    </div>`)}</div>`);
  }
  $('#copyInvite', root)?.addEventListener('click', async () => { await copyText(p.bot.inviteUrl); notify.success('Link de convite copiado'); });
}
