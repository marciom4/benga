import { html, ic, $, $$, notify, withLoading, confirmDialog, emptyState } from '../ui.js';
import { pageHead, rolePicker } from '../components/common.js';

export async function render(root, ctx) {
  const MODULES = Object.fromEntries(Object.entries(ctx.guild.meta?.dashboardModules || {}).filter(([k]) => k !== 'permissions'));
  root.innerHTML = String(html`${pageHead('Permissões do painel', 'Defina quais cargos podem acessar cada área do painel deste servidor.')}
    <div class="callout" style="margin-bottom:18px">${ic('lock')} O dono do servidor, membros com <strong>Administrador</strong> ou <strong>Gerenciar servidor</strong> e os cargos de administração definidos em Configurações têm acesso total.
      As permissões abaixo concedem acesso parcial e são verificadas no servidor a cada requisição, com base nos cargos atuais do membro no Discord.</div>
    <div class="card"><div class="card-head"><div><h3>Cargos com acesso</h3><p>Marque os módulos e clique em salvar na linha do cargo.</p></div><div id="add" style="min-width:260px"></div></div>
      <div class="card-body" id="table"></div></div>`);
  const table = $('#table', root);
  const roles = await ctx.roles();
  const roleOf = (id) => roles.find((r) => r.id === id);
  let entries = [];

  const renderTable = () => {
    if (!entries.length) { table.innerHTML = String(emptyState('Nenhum cargo com acesso parcial. Adicione um cargo acima.', 'key')); return; }
    table.innerHTML = String(html`<div class="table-wrap"><table class="table matrix"><thead><tr><th>Cargo</th>${Object.values(MODULES).map((l) => html`<th class="small">${l}</th>`)}<th></th></tr></thead><tbody>
      ${entries.map((p) => html`<tr data-role="${p.role_id}"><td class="nowrap"><span class="chip"><span class="dot" style="background:${roleOf(p.role_id)?.color || '#99aab5'}"></span>${p.role_name || roleOf(p.role_id)?.name || p.role_id}</span>${p.unsaved ? html` <span class="badge warning">não salvo</span>` : ''}</td>
        ${Object.keys(MODULES).map((m) => html`<td><input type="checkbox" data-module="${m}" ${p.modules.includes(m) ? 'checked' : ''}></td>`)}
        <td class="actions nowrap"><button class="btn btn-primary btn-xs" data-save="${p.role_id}" title="Salvar">${ic('save')}</button> <button class="btn btn-danger btn-xs" data-del="${p.role_id}" title="Remover">${ic('trash')}</button></td></tr>`)}
    </tbody></table></div>`);
  };

  const load = async () => {
    entries = await ctx.api.get(`${ctx.base}/permissions`);
    renderTable();
  };

  const adder = await rolePicker(ctx, null, {
    multiple: false,
    placeholder: 'Adicionar cargo…',
    onChange: (id) => {
      if (!id) return;
      adder.setValue(null);
      if (id === ctx.guildId) { notify.warning('Não é permitido conceder acesso a @everyone'); return; }
      if (entries.some((e) => e.role_id === id)) { notify.warning('Este cargo já está na lista'); return; }
      entries.unshift({ role_id: id, modules: ['overview'], unsaved: true });
      renderTable();
    },
  });
  $('#add', root).replaceWith(adder.el);

  table.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const roleId = b.dataset.save || b.dataset.del;
    const row = $(`tr[data-role="${roleId}"]`, table);
    const entry = entries.find((x) => x.role_id === roleId);
    if (b.dataset.save) {
      const modules = $$('[data-module]', row).filter((i) => i.checked).map((i) => i.dataset.module);
      if (!modules.length) { notify.warning('Selecione pelo menos um módulo'); return; }
      if (await withLoading(b, () => ctx.api.put(`${ctx.base}/permissions`, { role_id: roleId, modules }), { success: 'Permissões salvas' })) load();
      return;
    }
    if (entry?.unsaved) { entries = entries.filter((x) => x !== entry); renderTable(); return; }
    if (await confirmDialog({ title: 'Remover acesso', message: 'Membros com este cargo perderão o acesso parcial ao painel.', confirmLabel: 'Remover', danger: true })) {
      if (await withLoading(b, () => ctx.api.del(`${ctx.base}/permissions/${roleId}`), { success: 'Acesso removido' })) load();
    }
  });

  await load().catch((err) => notify.error('Erro', err.message));
}
