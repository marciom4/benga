import { html, ic, $, fmtDate, fmtRelative, emptyState, copyText, notify, modal, withLoading, toggleRow } from '../ui.js';
import { pageHead } from '../components/common.js';

const DAY = 86_400_000;
const toDateInput = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 10) : '');
// Fim do dia escolhido, no fuso do navegador.
const fromDateInput = (v) => (v ? new Date(`${v}T23:59:59`).getTime() : null);

function randomPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint32Array(10);
  crypto.getRandomValues(buf);
  return [...buf].map((n) => chars[n % chars.length]).join('');
}

function validity(c) {
  if (!c.enabled) return html`<span class="badge">Desativado</span>`;
  if (c.locked) return html`<span class="badge warning">Bloqueado (senha errada)</span>`;
  if (!c.expires_at) return html`<span class="badge success">Ativo</span>`;
  if (c.expired) return html`<span class="badge danger">Vencido</span>`;
  const days = Math.ceil((c.expires_at - Date.now()) / DAY);
  return html`<span class="badge ${days <= 7 ? 'warning' : 'success'}">${days <= 7 ? `Vence em ${days} dia(s)` : 'Ativo'}</span>`;
}

export async function render(root, ctx) {
  ctx.setTitle('Clientes', 'Donos do bot');
  const data = await ctx.api.get('/system/clients');
  const botName = (id) => data.bots.find((b) => b.id === String(id))?.name || (id ? 'Bot removido' : '—');

  root.innerHTML = String(html`${pageHead('Clientes', 'Crie o login de quem comprou o bot. O cliente entra em /cliente com usuário e senha, vê os dados da compra e gerencia os servidores do bot dele.',
    html`<button class="btn btn-ghost" id="copyLink">${ic('copy')} Link da área do cliente</button><button class="btn btn-primary" id="new">${ic('plus')} Novo cliente</button>`)}
    <div class="card"><div class="card-body" id="list"></div></div>`);

  const list = $('#list', root);
  if (!data.clients.length) list.innerHTML = String(emptyState('Nenhum cliente ainda. Clique em "Novo cliente".', 'users'));
  else {
    list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Cliente</th><th>Bot</th><th>Plano</th><th>Recursos</th><th>Validade</th><th>Situação</th><th>Último acesso</th><th></th></tr></thead><tbody>
      ${data.clients.map((c) => html`<tr>
        <td><strong>${c.display_name || c.username}</strong><div class="subtle small">usuário: <span class="mono">${c.username}</span></div></td>
        <td>${botName(c.bot_id)}</td>
        <td>${c.plan || '—'}</td>
        <td>${c.modules ? html`<span title="${c.modules.map((id) => data.modules.find((mo) => mo.id === id)?.label || id).join(', ')}">${c.modules.length} de ${data.modules.length}</span>` : 'Tudo'}</td>
        <td>${c.expires_at ? fmtDate(c.expires_at).split(/[ ,]/)[0] : 'Sem vencimento'}</td>
        <td>${validity(c)}</td>
        <td>${c.last_login_at ? html`<span title="${fmtDate(c.last_login_at)}">${fmtRelative(c.last_login_at)}</span>` : html`<span class="subtle">Nunca</span>`}</td>
        <td class="actions"><button class="btn btn-ghost btn-xs" data-edit="${c.id}">${ic('edit')} Editar</button>
          <button class="btn btn-danger btn-xs" data-remove="${c.id}" title="Excluir">${ic('trash')}</button></td></tr>`)}
    </tbody></table></div>`);
  }

  const reload = () => render(root, ctx);

  function showCredentials(username, password) {
    const text = `Área do cliente: ${window.location.origin}/cliente\nUsuário: ${username}\nSenha: ${password}`;
    modal({
      title: 'Dados de acesso do cliente',
      body: html`<p class="muted" style="margin-top:0">Envie estes dados para o cliente. A senha não aparece de novo depois que você fechar esta janela.</p>
        <pre class="answer mono" style="white-space:pre-wrap;margin:0">${text}</pre>`,
      actions: [{ label: 'Fechar' }, { label: 'Copiar', class: 'btn-primary', onClick: async () => { await copyText(text); notify.success('Dados copiados'); } }],
    });
  }

  function edit(c = null) {
    const isNew = !c;
    const m = modal({
      title: isNew ? 'Novo cliente' : `Editar ${c.display_name || c.username}`,
      size: 'lg',
      body: html`<div class="form-grid">
          <div class="field"><label>Usuário (login)</label><input class="input" id="username" maxlength="32" autocomplete="off" value="${c?.username || ''}" placeholder="Ex.: Luis"><span class="help">Letras, números, ponto, hífen ou sublinhado. Sem espaços.</span></div>
          <div class="field"><label>${isNew ? 'Senha' : 'Nova senha (opcional)'}</label><div style="display:flex;gap:8px"><input class="input mono" id="password" maxlength="128" autocomplete="new-password" placeholder="${isNew ? 'Mínimo 6 caracteres' : 'Deixe vazio para manter'}">
            <button class="btn btn-ghost" id="gen" type="button" title="Gerar senha">${ic('refresh')}</button></div></div>
          <div class="field"><label>Nome do cliente</label><input class="input" id="display_name" maxlength="60" value="${c?.display_name || ''}" placeholder="Ex.: Luis Souza"></div>
          <div class="field"><label>Bot do cliente</label><select class="select" id="bot_id"><option value="">Nenhum</option>
            ${data.bots.map((b) => html`<option value="${b.id}" ${String(c?.bot_id ?? '') === b.id ? 'selected' : ''}>${b.name}${b.main ? ' (principal)' : ''}</option>`)}</select>
            <span class="help">O cliente gerencia todos os servidores em que este bot está.</span></div>
          <div class="field"><label>Plano</label><input class="input" id="plan" maxlength="60" value="${c?.plan || ''}" placeholder="Ex.: Mensal, Anual, Vitalício"></div>
          <div class="field"><label>Válido até</label><div style="display:flex;gap:8px"><input class="input" type="date" id="expires_at" value="${toDateInput(c?.expires_at)}">
            <button class="btn btn-ghost" type="button" data-add="30">+30 dias</button><button class="btn btn-ghost" type="button" data-add="365">+1 ano</button></div>
            <span class="help">Vazio = sem vencimento. Vencido, o cliente ainda entra, mas não gerencia os servidores.</span></div>
        </div>
        <div class="field" style="margin-top:14px"><label>Contato de suporte</label><input class="input" id="support" maxlength="200" value="${c?.support || ''}" placeholder="Ex.: link do seu servidor, WhatsApp ou e-mail"></div>
        <div class="field" style="margin-top:14px"><label>Aviso para o cliente</label><textarea class="textarea" id="notice" rows="3" maxlength="1000" placeholder="Aparece no topo da área do cliente. Ex.: Manutenção domingo às 22h.">${c?.notice || ''}</textarea></div>
        <div class="field" style="margin-top:14px"><label>O que o cliente pode usar</label>
          <div style="display:flex;gap:8px;margin-bottom:8px"><button class="btn btn-ghost btn-xs" type="button" id="modAll">Marcar tudo</button><button class="btn btn-ghost btn-xs" type="button" id="modNone">Desmarcar tudo</button></div>
          <div id="mods" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px 14px">
            ${data.modules.map((mo) => html`<label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" value="${mo.id}" ${!c?.modules || c.modules.includes(mo.id) ? 'checked' : ''}> ${mo.label}</label>`)}
          </div>
          <span class="help">O que ficar desmarcado some do painel e para de funcionar no Discord, em todos os servidores do bot deste cliente. Visão geral, Configurações, Permissões e Auditoria ficam sempre liberadas.</span></div>
        <div style="margin-top:14px">${toggleRow('enabled', c ? c.enabled : true, 'Conta ativa', 'Desativada, o cliente não consegue entrar.')}
          ${c?.locked ? toggleRow('unlock', true, 'Desbloquear agora', 'A conta foi bloqueada por 15 minutos depois de várias senhas erradas.') : ''}</div>`,
      actions: [{ label: 'Cancelar' }, {
        label: isNew ? 'Criar cliente' : 'Salvar', class: 'btn-primary',
        onClick: async ({ button, close }) => {
          const v = (id) => $(`#${id}`, m.root).value.trim();
          const body = {
            username: v('username'), display_name: v('display_name'), bot_id: v('bot_id'), plan: v('plan'),
            expires_at: fromDateInput(v('expires_at')), support: v('support'), notice: v('notice'),
            enabled: $('[name=enabled]', m.root).checked,
          };
          const boxes = [...m.root.querySelectorAll('#mods input')];
          const picked = boxes.filter((b) => b.checked).map((b) => b.value);
          body.modules = picked.length === boxes.length ? null : picked;
          const password = $('#password', m.root).value;
          if (password) body.password = password;
          if ($('[name=unlock]', m.root)?.checked) body.unlock = true;
          if (body.username.length < 3) return notify.warning('O usuário precisa ter pelo menos 3 caracteres');
          if (isNew && password.length < 6) return notify.warning('A senha precisa ter pelo menos 6 caracteres');
          if (password && password.length < 6) return notify.warning('A nova senha precisa ter pelo menos 6 caracteres');
          const res = await withLoading(button, () => (isNew ? ctx.api.post('/system/clients', body) : ctx.api.put(`/system/clients/${c.id}`, body)),
            { success: isNew ? 'Cliente criado' : 'Cliente atualizado' });
          if (!res) return null;
          close();
          await reload();
          if (password) showCredentials(res.username, password);
          return null;
        },
      }],
    });
    const setAll = (v) => m.root.querySelectorAll('#mods input').forEach((b) => { b.checked = v; });
    $('#modAll', m.root).addEventListener('click', () => setAll(true));
    $('#modNone', m.root).addEventListener('click', () => setAll(false));
    $('#gen', m.root).addEventListener('click', () => { $('#password', m.root).value = randomPassword(); });
    m.root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      const input = $('#expires_at', m.root);
      const base = Math.max(Date.now(), fromDateInput(input.value) || 0);
      input.value = toDateInput(base + Number(b.dataset.add) * DAY);
    });
  }

  $('#new', root).addEventListener('click', () => edit());
  $('#copyLink', root).addEventListener('click', async () => { await copyText(`${window.location.origin}/cliente`); notify.success('Link copiado'); });
  list.addEventListener('click', (e) => {
    const id = Number(e.target.closest('[data-edit]')?.dataset.edit);
    if (id) return edit(data.clients.find((c) => c.id === id));
    const rid = Number(e.target.closest('[data-remove]')?.dataset.remove);
    if (!rid) return null;
    const c = data.clients.find((x) => x.id === rid);
    return modal({
      title: `Excluir ${c.display_name || c.username}?`,
      body: html`<p class="muted" style="margin:0">O login <strong>${c.username}</strong> para de funcionar na hora. O bot e os servidores não são afetados.</p>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Excluir', class: 'btn-danger',
        onClick: async ({ button, close }) => {
          const res = await withLoading(button, () => ctx.api.post(`/system/clients/${rid}/remove`), { success: 'Cliente excluído' });
          if (res) { close(); reload(); }
        },
      }],
    });
  });
}
