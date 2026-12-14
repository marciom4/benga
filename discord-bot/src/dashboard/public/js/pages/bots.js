import { html, ic, $, avatar, fmtNumber, fmtDuration, fmtRelative, fmtDate, emptyState, copyText, notify, modal, withLoading, confirmDialog } from '../ui.js';
import { pageHead } from '../components/common.js';

const STEPS = html`<ol class="steps">
  <li>Abra o <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">Developer Portal</a> e crie um aplicativo (<em>New Application</em>) com o nome e a foto do bot.</li>
  <li>Na aba <strong>Bot</strong>, ligue <strong>SERVER MEMBERS INTENT</strong> e <strong>MESSAGE CONTENT INTENT</strong> e salve.</li>
  <li>Ainda na aba <strong>Bot</strong>, clique em <strong>Reset Token</strong>, copie o token e cole abaixo.</li>
</ol>`;

function statusBadge(b) {
  if (!b.enabled) return html`<span class="badge">Desligado</span>`;
  if (b.online) return html`<span class="badge success">Online</span>`;
  if (b.last_error) return html`<span class="badge danger">Com erro</span>`;
  return html`<span class="badge warning">Conectando...</span>`;
}

export async function render(root, ctx) {
  ctx.setTitle('Bots conectados', 'Donos do bot');
  const data = await ctx.api.get('/system/bots');
  const all = [data.main, ...data.bots].filter(Boolean);
  const online = all.filter((b) => b.online).length;
  root.innerHTML = String(html`${pageHead('Bots conectados', 'Ligue outros bots a este sistema. Cada um tem nome e foto próprios e funciona com todos os recursos (tickets, set, IA...), gerenciado por este mesmo painel. Visível só para os donos do bot.',
    data.bots.length < data.limit ? html`<button class="btn btn-primary" id="add">${ic('plus')} Conectar bot</button>` : '')}
    <div class="grid grid-4" style="margin-bottom:18px">
      <div class="card stat"><div class="stat-icon">${ic('bot')}</div><div class="label">Bots</div><div class="value">${fmtNumber(all.length)}</div><div class="hint">${data.bots.length} de ${data.limit} extras</div></div>
      <div class="card stat"><div class="stat-icon success">${ic('activity')}</div><div class="label">Online</div><div class="value">${fmtNumber(online)}</div></div>
      <div class="card stat"><div class="stat-icon">${ic('server')}</div><div class="label">Servidores</div><div class="value">${fmtNumber(all.reduce((n, b) => n + b.guilds, 0))}</div></div>
      <div class="card stat"><div class="stat-icon warning">${ic('layers')}</div><div class="label">Memória do processo</div><div class="value">${fmtNumber(data.memory)} MB</div><div class="hint">Cada bot extra usa uns 20–40 MB</div></div>
    </div>
    <div class="card"><div class="card-body" id="list"></div></div>
    <div class="callout" style="margin-top:16px">${ic('key')} <strong>Para não colar os tokens de novo a cada atualização:</strong> coloque no <span class="kbd">.env</span> do bot (o da Discloud) a linha
      <span class="kbd">EXTRA_BOT_TOKENS=token1,token2</span>, com os tokens dos bots extras separados por vírgula. O .env vai junto em toda atualização, então os bots voltam sozinhos.</div>`);

  const list = $('#list', root);
  if (!all.length) list.innerHTML = String(emptyState('Nenhum bot conectado.', 'bot'));
  else {
    list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Bot</th><th>Situação</th><th>Servidores</th><th>Membros</th><th>Ligado há</th><th></th></tr></thead><tbody>
      ${all.map((b) => html`<tr>
        <td><div style="display:flex;align-items:center;gap:10px">${avatar(b.avatar, b.name, 'avatar')}<div><strong>${b.name}</strong> ${b.main ? html`<span class="badge">principal</span>` : ''}
          <div class="subtle small mono">${b.tag || b.app_id}</div></div></div>
          ${b.last_error ? html`<div class="small" style="color:var(--danger);margin-top:6px;max-width:420px">${b.last_error}</div>` : ''}</td>
        <td>${statusBadge(b)}${b.online && b.ping != null ? html`<div class="subtle small">${b.ping} ms</div>` : ''}</td>
        <td>${fmtNumber(b.guilds)}</td>
        <td>${fmtNumber(b.members)}</td>
        <td>${b.online ? fmtDuration(b.uptime) : '—'}${b.created_at ? html`<div class="subtle small" title="${fmtDate(b.created_at)}">adicionado ${fmtRelative(b.created_at)}</div>` : ''}</td>
        <td class="actions">
          <button class="btn btn-ghost btn-xs" data-invite="${b.id}" title="Copiar link de convite">${ic('copy')} Convite</button>
          ${b.main ? '' : html`
            <button class="btn btn-ghost btn-xs" data-toggle="${b.id}">${b.enabled ? html`${ic('x')} Desligar` : html`${ic('check')} Ligar`}</button>
            ${b.enabled ? html`<button class="btn btn-ghost btn-xs" data-restart="${b.id}" title="Reconectar">${ic('refresh')}</button>` : ''}
            <button class="btn btn-ghost btn-xs" data-token="${b.id}" title="Trocar token">${ic('key')}</button>
            <button class="btn btn-danger btn-xs" data-remove="${b.id}" title="Remover">${ic('trash')}</button>`}
        </td></tr>`)}
    </tbody></table></div>
    <p class="subtle small" style="margin:14px 0 0">Para colocar um bot num servidor, copie o <strong>Convite</strong> e abra no navegador. Se um servidor tiver mais de um destes bots, só o primeiro da lista responde lá, para nada sair repetido.</p>`);
  }

  const reload = () => render(root, ctx);
  const find = (id) => all.find((b) => String(b.id) === String(id));

  function tokenModal({ title, intro, submitLabel, onSubmit }) {
    const m = modal({
      title,
      size: 'lg',
      body: html`${intro}<div class="field" style="margin-top:14px"><label>Token do bot</label>
        <input class="input mono" id="token" type="password" autocomplete="off" spellcheck="false" placeholder="Cole aqui o token">
        <span class="help">O token fica guardado criptografado e nunca mais aparece no painel. Não mostre o token para ninguém.</span></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: submitLabel, class: 'btn-primary',
        onClick: async ({ button, close }) => {
          const token = $('#token', m.root).value.trim();
          if (token.length < 50) return notify.warning('Cole o token completo do bot');
          const res = await withLoading(button, () => onSubmit(token));
          if (res) { close(); reload(); }
          return null;
        },
      }],
    });
  }

  $('#add', root)?.addEventListener('click', () => tokenModal({
    title: 'Conectar um bot',
    intro: STEPS,
    submitLabel: 'Conectar',
    onSubmit: async (token) => {
      const res = await ctx.api.post('/system/bots', { token });
      if (res.last_error) notify.warning(`${res.name} foi salvo, mas não conectou`, res.last_error);
      else notify.success(`${res.name} conectado`, 'Agora use o Convite para colocá-lo nos servidores.');
      return res;
    },
  }));

  list.addEventListener('click', async (e) => {
    const t = (k) => e.target.closest(`[data-${k}]`)?.dataset[k];
    let id = t('invite');
    if (id) { await copyText(find(id).inviteUrl); return notify.success('Link de convite copiado'); }
    id = t('toggle');
    if (id) {
      const b = find(id);
      if (b.enabled && !(await confirmDialog({ title: `Desligar ${b.name}?`, message: 'O bot fica offline e para de responder nos servidores até você ligar de novo. Nada é apagado.', confirmLabel: 'Desligar', danger: true }))) return null;
      const res = await withLoading(e.target.closest('button'), () => ctx.api.post(`/system/bots/${id}/toggle`, { enabled: !b.enabled }));
      if (res?.last_error) notify.warning('Não conectou', res.last_error);
      return res && reload();
    }
    id = t('restart');
    if (id) {
      const res = await withLoading(e.target.closest('button'), () => ctx.api.post(`/system/bots/${id}/restart`), { success: 'Reconectando' });
      return res && reload();
    }
    id = t('token');
    if (id) {
      return tokenModal({ title: `Trocar o token de ${find(id).name}`, intro: html`<p class="muted" style="margin:0">Use quando você resetou o token no Developer Portal ou quando o bot mostra erro de token.</p>`,
        submitLabel: 'Salvar token', onSubmit: (token) => ctx.api.put(`/system/bots/${id}/token`, { token }) });
    }
    id = t('remove');
    if (id) {
      const b = find(id);
      const m = modal({
        title: `Remover ${b.name}`,
        body: html`<p style="margin-top:0">O bot sai do ar e o token é apagado daqui. Ele <strong>não</strong> sai dos servidores sozinho: as configurações deles continuam salvas e voltam a valer se você conectar o bot de novo.</p>
          <div class="field"><label>Digite o nome do bot para confirmar</label><input class="input" id="confirm" autocomplete="off" placeholder="${b.name}"></div>`,
        actions: [{ label: 'Cancelar' }, {
          label: 'Remover', class: 'btn-danger',
          onClick: async ({ button, close }) => {
            const typed = $('#confirm', m.root).value.trim();
            if (typed !== b.name.trim()) return notify.warning('O nome digitado não confere');
            const res = await withLoading(button, () => ctx.api.post(`/system/bots/${id}/remove`, { confirm: typed }), { success: `${b.name} removido` });
            if (res) { close(); reload(); }
            return null;
          },
        }],
      });
    }
    return null;
  });
}
