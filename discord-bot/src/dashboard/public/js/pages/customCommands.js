import { html, ic, $, notify, withLoading, fmtNumber, emptyState, toggleRow, modal, confirmDialog } from '../ui.js';
import { pageHead, channelPicker, rolePicker, mount, editorFor, moduleDisabledNotice } from '../components/common.js';

const TRIGGERS = {
  command: ['Comando', 'A pessoa digita o prefixo + o nome (ex.: !regras) ou usa /cmd nome.'],
  exact: ['Mensagem igual', 'Responde quando a mensagem é exatamente essa palavra (ex.: "ip").'],
  contains: ['Mensagem contém', 'Responde quando a palavra aparece em qualquer lugar da mensagem. Espera 30 s entre respostas para a mesma pessoa.'],
};
const VARS = ['{user}', '{user.name}', '{server}', '{memberCount}', '{channel}', '{args}', '{args.1}', '{uses}'];
const EMPTY = { name: '', aliases: [], trigger: 'command', response: { content: '', embeds: [], buttons: [] }, allowed_roles: [], allowed_channels: [], delete_trigger: false, reply: true, enabled: true };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Comandos personalizados', 'Crie respostas próprias: comandos como !regras, ou respostas automáticas quando alguém escreve uma palavra.')}
    ${moduleDisabledNotice(ctx, 'customCommands', 'Comandos personalizados')}
    <div class="card"><div class="card-head"><div><h3>Comandos</h3><p class="muted small" id="hint"></p></div><button class="btn btn-primary" id="new">${ic('plus')} Novo comando</button></div><div class="card-body" id="list"></div></div>`);
  let prefix = '!';
  let rows = [];

  async function load() {
    const d = await ctx.api.get(`${ctx.base}/custom-commands`);
    rows = d.rows; prefix = d.prefix;
    $('#hint', root).textContent = `Prefixo do servidor: ${prefix} (muda em Configurações). Também funcionam com /cmd nome.`;
    const list = $('#list', root);
    if (!rows.length) { list.innerHTML = String(emptyState('Nenhum comando ainda. Exemplos: !regras, !ip, !redes, ou responder "bom dia".', 'zap')); return; }
    list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Nome</th><th>Tipo</th><th>Usos</th><th>Situação</th><th></th></tr></thead><tbody>
      ${rows.map((c) => html`<tr><td><strong class="mono">${c.trigger === 'command' ? prefix : ''}${c.name}</strong>${c.aliases.length ? html`<div class="muted small">também: ${c.aliases.join(', ')}</div>` : ''}</td>
        <td>${TRIGGERS[c.trigger][0]}</td><td>${fmtNumber(c.uses)}</td><td>${c.enabled ? html`<span class="badge success">Ativo</span>` : html`<span class="badge">Pausado</span>`}</td>
        <td class="nowrap"><div class="btn-group"><button class="btn btn-ghost btn-sm" data-edit="${c.id}">${ic('edit')} Editar</button><button class="btn btn-ghost btn-sm" data-del="${c.id}" title="Apagar">${ic('trash')}</button></div></td></tr>`)}</tbody></table></div>`);
  }

  async function editor(item) {
    const f = item ? structuredClone(item) : structuredClone(EMPTY);
    const msg = await editorFor(ctx, f.response, { variables: VARS });
    const m = modal({
      title: item ? `Editar: ${item.name}` : 'Novo comando',
      size: 'xl',
      body: html`<div class="form-grid" style="margin-bottom:18px">
          <div class="field"><label>Nome</label><input class="input mono" id="name" maxlength="60" value="${f.name}" placeholder="regras"><span class="help" id="nameHelp">Sem espaço. Letras, números, - e _.</span></div>
          <div class="field"><label>Outros nomes (opcional)</label><input class="input mono" id="aliases" value="${f.aliases.join(', ')}" placeholder="rules, regra"><span class="help">Separados por vírgula.</span></div>
          <div class="field"><label>Quando responder</label><select class="select" id="trigger">${Object.entries(TRIGGERS).map(([k, [l]]) => html`<option value="${k}" ${f.trigger === k ? 'selected' : ''}>${l}</option>`)}</select><span class="help" id="triggerHelp"></span></div>
        </div>
        <div class="form-grid" style="margin-bottom:18px">
          <div class="field"><label>Só para estes cargos (opcional)</label><div id="roles"></div></div>
          <div class="field"><label>Só nestes canais (opcional)</label><div id="channels"></div></div>
        </div>
        <div class="card" style="margin-bottom:18px"><div class="card-body">
          ${toggleRow('enabled', f.enabled, 'Ativo', 'Desligue para pausar sem apagar.')}
          ${toggleRow('reply', f.reply, 'Responder à mensagem', 'A resposta aparece como "resposta" à mensagem da pessoa.')}
          ${toggleRow('delete_trigger', f.delete_trigger, 'Apagar a mensagem da pessoa', 'Útil para comandos como !regras, deixando só a resposta.')}
        </div></div>
        <div class="callout" style="margin-bottom:12px">Variáveis: ${VARS.map((v) => html`<span class="kbd">${v}</span> `)} — <span class="kbd">{args}</span> é o que a pessoa escreveu depois do comando.</div>
        <div id="editor"></div>`,
      actions: [{ label: 'Cancelar' }, { label: 'Salvar', class: 'btn-primary', onClick: async ({ button, close }) => {
        const data = {
          id: item?.id, name: $('#name', m.root).value.trim().toLowerCase(), trigger: $('#trigger', m.root).value,
          aliases: $('#aliases', m.root).value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
          response: msg.getValue(), allowed_roles: pick.roles.getValue(), allowed_channels: pick.channels.getValue(),
          enabled: $('[name=enabled]', m.root).checked, reply: $('[name=reply]', m.root).checked, delete_trigger: $('[name=delete_trigger]', m.root).checked,
        };
        if (!data.name) return notify.warning('Dê um nome ao comando');
        if (data.trigger === 'command' && /\s/.test(data.name)) return notify.warning('Nome de comando não pode ter espaço');
        const saved = await withLoading(button, () => ctx.api.post(`${ctx.base}/custom-commands`, data), { success: 'Comando salvo' });
        if (saved) { close(); load(); }
        return null;
      } }],
    });
    const pick = {
      roles: mount(m.root, '#roles', await rolePicker(ctx, f.allowed_roles, { multiple: true, placeholder: 'Todos' })),
      channels: mount(m.root, '#channels', await channelPicker(ctx, f.allowed_channels, { multiple: true, placeholder: 'Todos' })),
    };
    $('#editor', m.root).appendChild(msg.el);
    const help = () => {
      const t = $('#trigger', m.root).value;
      $('#triggerHelp', m.root).textContent = TRIGGERS[t][1];
      $('#nameHelp', m.root).textContent = t === 'command' ? 'Sem espaço. Letras, números, - e _.' : 'Pode ser uma frase, ex.: bom dia.';
    };
    $('#trigger', m.root).addEventListener('change', help); help();
  }

  $('#new', root).addEventListener('click', () => editor(null));
  $('#list', root).addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]');
    if (ed) return editor(rows.find((r) => r.id === Number(ed.dataset.edit)));
    const del = e.target.closest('[data-del]');
    if (!del) return null;
    const c = rows.find((r) => r.id === Number(del.dataset.del));
    if (!(await confirmDialog({ title: 'Apagar comando', message: `Apagar o comando "${c.name}"?`, confirmLabel: 'Apagar', danger: true }))) return null;
    const r = await withLoading(del, () => ctx.api.del(`${ctx.base}/custom-commands/${c.id}`));
    if (r) { notify.success('Comando apagado'); load(); }
    return null;
  });
  await load();
}
