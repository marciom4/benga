import { html, ic, $, $$, emptyState, withLoading, notify, confirmDialog, modal, copyText } from '../ui.js';
import { pageHead } from '../components/common.js';

const CH = { site: ['globe', 'Site'], whatsapp: ['message', 'WhatsApp'], instagram: ['heart', 'Instagram'] };

export async function render(root, ctx) {
  const owner = !!ctx.me?.isOwner;
  ctx.setTitle('Bots de atendimento', owner ? 'Central' : 'Minha conta');

  async function load() {
    const d = await ctx.api.get(owner ? '/system/chatbots' : '/client/chatbots');
    const rows = d.rows;
    const site = owner ? await ctx.api.get('/system/assistant').then((a) => ({ ...a, demoId: a.demoId ?? null })).catch(() => ({})) : {};
    root.innerHTML = String(html`${pageHead('Bots de atendimento',
      owner ? 'Bots que respondem sozinhos no site, no WhatsApp e no Instagram dos seus clientes. Menu de botões, respostas prontas e IA. Quando o cliente pede uma pessoa, a conversa aparece aqui.'
        : 'Seus bots de atendimento: configure as respostas e responda as conversas que pediram um atendente.',
      owner ? html`<button class="btn btn-primary" id="new">${ic('plus')} Novo bot</button>` : '')}
      ${rows.length ? html`<div class="chatbot-grid">${rows.map((b) => html`<div class="card chatbot-card">
        <div class="card-body">
          <div class="cb-top">
            <span class="cb-av" style="background:${b.config.color}">${(b.config.businessName || b.name).charAt(0).toUpperCase()}</span>
            <div style="min-width:0;flex:1"><strong class="truncate" style="display:block">${b.name}</strong>
              <span class="subtle small">${b.account ? `Cliente: ${b.account.display_name || b.account.username}` : 'Seu (sem cliente)'}</span></div>
            ${b.live ? html`<span class="badge success">Ligado</span>` : html`<span class="badge">${b.enabled ? 'Cliente vencido' : 'Desligado'}</span>`}
          </div>
          <div class="cb-channels">${Object.entries(CH).map(([k, [icon, label]]) => html`<span class="cb-ch ${b.config.channels[k] ? 'on' : ''}">${ic(icon)} ${label}</span>`)}</div>
          <div class="cb-stats"><div><strong>${b.stats.total}</strong><span>conversas</span></div><div><strong class="${b.stats.waiting ? 'text-warning' : ''}">${b.stats.waiting}</strong><span>esperando atendente</span></div><div><strong>${b.stats.unread}</strong><span>não lidas</span></div></div>
          <div class="btn-group" style="margin-top:14px">
            <a class="btn btn-primary btn-sm" href="/dashboard/chatbots/${b.id}" data-link>${ic('settings')} Abrir</a>
            <button class="btn btn-ghost btn-sm" data-copy="${b.chat_url}" title="Copiar o link do chat">${ic('copy')} Link</button>
            ${owner ? html`<button class="btn btn-ghost btn-sm" data-edit="${b.id}" title="Nome, cliente, ligar ou desligar">${ic('edit')}</button>
              <button class="btn btn-ghost btn-sm btn-icon" data-del="${b.id}" title="Apagar">${ic('trash')}</button>` : ''}
          </div>
        </div></div>`)}</div>`
        : emptyState(owner ? 'Nenhum bot de atendimento ainda. Clique em "Novo bot" para criar o primeiro.' : 'Você ainda não tem bots de atendimento.', 'message')}
      ${owner ? html`<div class="card" style="margin-top:18px"><div class="card-body">
        <h3 style="margin-top:0">Como vender</h3>
        <ol class="steps-list">
          <li>Crie a conta do cliente em <a href="/dashboard/clients" data-link>Clientes</a> (login e senha). Ele não precisa de bot do Discord.</li>
          <li>Crie o bot aqui e escolha o cliente. Ele entra em /cliente e edita as respostas sozinho.</li>
          <li>Para o site: copie o código na aba Canais e cole no site dele. Sem site? Mande o link do chat (serve para bio do Instagram e WhatsApp).</li>
          <li>Quando o plano do cliente vencer, o bot para de responder sozinho.</li>
        </ol></div></div>
      <div class="card" style="margin-top:18px"><div class="card-head"><div><h3>Site DRN Assistente</h3><p class="muted small">A página que vende o assistente: <a href="/assistente" target="_blank" rel="noopener">/assistente</a></p></div></div><div class="card-body">
        <div class="grid grid-2">
          <div class="field"><label>Bot de demonstração</label><select class="select" id="as-demo"><option value="">Nenhum (mostra só o celular animado)</option>
            ${rows.map((b) => html`<option value="${b.id}" ${String(site.demoId || '') === String(b.id) ? 'selected' : ''}>${b.name}</option>`)}</select>
            <p class="help">Quem visita o site conversa com este bot. Use um bot seu, com respostas de exemplo.</p></div>
          <div class="field"><label>Link do botão "Quero o meu"</label><input class="input" id="as-buy" placeholder="https://discord.gg/... (vazio = abre um ticket no DRN Suporte)" value="${site.buyUrl || ''}">
            <p class="help">Pode ser o convite do seu servidor de vendas ou um link de WhatsApp.</p></div>
        </div>
        <button class="btn btn-primary" id="as-save">${ic('save')} Salvar</button>
      </div></div>` : ''}`);
    $('#as-save', root)?.addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.api.put('/system/assistant', { demoId: $('#as-demo', root).value || null, buyUrl: $('#as-buy', root).value.trim() }), { success: 'Site do Assistente atualizado.' }));

    $$('[data-copy]', root).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copy)));
    $('#new', root)?.addEventListener('click', () => editDialog(null, d.clients));
    $$('[data-edit]', root).forEach((b) => b.addEventListener('click', () => editDialog(rows.find((r) => String(r.id) === b.dataset.edit), d.clients)));
    $$('[data-del]', root).forEach((b) => b.addEventListener('click', async () => {
      const r = rows.find((x) => String(x.id) === b.dataset.del);
      if (!(await confirmDialog({ title: `Apagar "${r.name}"?`, message: 'O bot e todas as conversas dele são apagados. O chat some do site do cliente.', confirmLabel: 'Apagar', danger: true }))) return;
      await withLoading(b, async () => { await ctx.api.post(`/system/chatbots/${r.id}/remove`); await load(); }, { success: 'Bot apagado' });
    }));
  }

  function editDialog(row, clients) {
    const m = modal({
      title: row ? `Editar "${row.name}"` : 'Novo bot de atendimento',
      body: html`<div class="field"><label>Nome do negócio</label><input class="input" id="cb-name" maxlength="60" placeholder="Ex.: Açaí do Zé" value="${row?.name || ''}"></div>
        <div class="field"><label>Cliente</label><select class="select" id="cb-acc"><option value="">Nenhum (o bot é seu)</option>
          ${clients.map((c) => html`<option value="${c.id}" ${row?.account_id === c.id ? 'selected' : ''}>${c.display_name || c.username} (${c.username})</option>`)}</select>
          <p class="help">O cliente vê e edita só este bot. A validade da conta dele vale para o bot.</p></div>
        ${row ? html`<label class="checkbox"><input type="checkbox" id="cb-on" ${row.enabled ? 'checked' : ''}> Bot ligado</label>` : ''}`,
      actions: [{ label: 'Cancelar' }, {
        label: row ? 'Salvar' : 'Criar', class: 'btn-primary', onClick: async ({ close }) => {
          const body = { name: $('#cb-name', m.root).value, account_id: $('#cb-acc', m.root).value || null };
          if (row) body.enabled = $('#cb-on', m.root).checked;
          try {
            const res = row ? await ctx.api.put(`/system/chatbots/${row.id}`, body) : await ctx.api.post('/system/chatbots', body);
            notify.success(row ? 'Salvo' : 'Bot criado');
            close();
            if (!row) { ctx.navigate(`/dashboard/chatbots/${res.id}`); return; }
            await load();
          } catch (err) { notify.error('Não foi possível salvar', err.message); }
        },
      }],
    });
  }

  await load();
}
