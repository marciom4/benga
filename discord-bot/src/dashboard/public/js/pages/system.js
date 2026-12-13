import { html, fmtDate, emptyState, pager, $ } from '../ui.js';
import { pageHead } from '../components/common.js';
import { qs } from '../api.js';

const TYPES = {
  login: ['success', 'Login'], logout: ['', 'Logout'], login_failed: ['danger', 'Falha de login'], oauth_state_invalid: ['danger', 'State OAuth inválido'],
  csrf_invalid: ['danger', 'CSRF inválido'], csrf_origin_mismatch: ['danger', 'Origem inválida'], rate_limited: ['warning', 'Rate limit'],
  forbidden_guild: ['warning', 'Acesso negado (servidor)'], forbidden_module: ['warning', 'Acesso negado (módulo)'], forbidden_full: ['warning', 'Ação restrita'], forbidden_owner_route: ['warning', 'Rota de dono'], bot_left_guild: ['danger', 'Bot removido de servidor'], bot_added: ['info', 'Bot extra conectado'], bot_removed: ['danger', 'Bot extra removido'], bot_token_changed: ['warning', 'Token de bot trocado'], admin_login: ['info', 'Login do dono (senha)'], admin_login_failed: ['danger', 'Login do dono falhou'], client_login: ['info', 'Login de cliente'], client_login_failed: ['warning', 'Login de cliente falhou'], client_account: ['info', 'Conta de cliente alterada'],
};

export async function render(root, ctx) {
  ctx.setTitle('Segurança do sistema', 'Donos do bot');
  root.innerHTML = String(html`${pageHead('Logs de segurança', 'Logins, tentativas negadas, falhas de CSRF e limites de requisição.')}<div class="card"><div class="card-body" id="body"></div></div>`);
  const load = async (page = 1) => {
    const data = await ctx.api.get(`/system/security${qs({ page })}`);
    const body = $('#body', root);
    if (!data.rows.length) { body.innerHTML = String(emptyState('Nenhum evento registrado.')); return; }
    body.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Evento</th><th>Usuário</th><th>IP</th><th>Detalhes</th><th>Data</th></tr></thead><tbody>
      ${data.rows.map((r) => { const [c, l] = TYPES[r.type] || ['', r.type]; return html`<tr><td><span class="badge ${c}">${l}</span></td><td class="mono">${r.user_id || '—'}</td><td class="mono">${r.ip || '—'}</td><td class="small muted truncate" style="max-width:340px">${r.details ? JSON.stringify(r.details) : '—'}</td><td class="nowrap">${fmtDate(r.created_at)}</td></tr>`; })}
    </tbody></table></div>`);
    body.appendChild(pager(data, load));
  };
  await load();
}
