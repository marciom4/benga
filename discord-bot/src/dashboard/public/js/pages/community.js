import { html, ic, $, $$, notify, withLoading, fmtNumber, emptyState, toggleRow, modal, avatar, pager } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, moduleDisabledNotice, memberSearch } from '../components/common.js';
import { qs } from '../api.js';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const person = (p) => html`<div class="user-cell">${avatar(p.avatar, p.name || p.user_id)}<div><strong>${p.name || 'Saiu do servidor'}</strong><div class="muted small mono">${p.username || p.user_id}</div></div></div>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Comunidade', 'Destaques com estrelas, aniversários e uma economia simples com loja de cargos.')}
    <div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function starboardView() {
    const s = await ctx.settings('starboard');
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'starboard', 'Destaques (⭐)')}
      <div class="card"><div class="card-head"><div><h3>Destaques</h3><p class="muted small">Quando uma mensagem recebe estrelas suficientes, o bot copia ela para o canal de destaques.</p></div></div><div class="card-body">
        <div class="field"><label>Canal de destaques</label><div id="channel"></div></div>
        <div class="grid grid-2" style="margin-top:14px"><div class="field"><label>Emoji</label><input class="input" id="emoji" value="${s.emoji}" maxlength="64"><div class="help">Um emoji comum (⭐) ou de servidor (&lt;:nome:id&gt;).</div></div>
        <div class="field"><label>Quantas reações precisa</label><input class="input" id="threshold" type="number" min="1" max="100" value="${s.threshold}"></div></div>
        <div class="field"><label>Canais ignorados</label><div id="ignored"></div></div>
        ${toggleRow('selfStar', s.selfStar, 'Contar a estrela do próprio autor', 'Desligado: quem escreveu não conta para o próprio destaque.')}
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = {
      channel: mount(body, '#channel', await channelPicker(ctx, s.channel)),
      ignored: mount(body, '#ignored', await channelPicker(ctx, s.ignoredChannels, { multiple: true, kind: 'any', placeholder: 'Nenhum' })),
    };
    $('#save', body).addEventListener('click', (e) => {
      const data = { channel: pick.channel.getValue() || null, emoji: $('#emoji', body).value.trim() || '⭐', threshold: Number($('#threshold', body).value) || 3, selfStar: $('[name=selfStar]', body).checked, ignoredChannels: pick.ignored.getValue() };
      if (!data.channel) return notify.warning('Escolha o canal de destaques');
      return withLoading(e.currentTarget, () => ctx.saveSettings('starboard', data), { success: 'Destaques salvos' });
    });
  }

  async function birthdaysView() {
    const [s, list] = await Promise.all([ctx.settings('birthdays'), ctx.api.get(`${ctx.base}/community/birthdays`)]);
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'birthdays', 'Aniversários')}<div class="grid grid-2">
      <div class="card"><div class="card-head"><div><h3>Aniversários</h3><p class="muted small">Cada membro registra o seu com <span class="kbd">/aniversario definir</span>. No dia, o bot avisa e dá o cargo por 24 horas.</p></div></div><div class="card-body">
        <div class="field"><label>Canal do aviso</label><div id="channel"></div></div>
        <div class="field"><label>Cargo de aniversariante (opcional)</label><div id="role"></div></div>
        <div class="field"><label>Mensagem</label><textarea class="textarea" id="message" rows="3" maxlength="1000">${s.message}</textarea><div class="help"><span class="kbd">{user}</span> <span class="kbd">{user.name}</span> <span class="kbd">{age}</span> (se a pessoa disse o ano) <span class="kbd">{server}</span></div></div>
        <div class="field"><label>Horário do aviso</label><select class="select" id="hour" style="width:auto">${Array.from({ length: 24 }, (_, h) => html`<option value="${h}" ${h === s.hour ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`)}</select><div class="help">No fuso do servidor.</div></div>
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>
      <div class="card"><div class="card-head"><div><h3>Próximos</h3><p class="muted small">${fmtNumber(list.total)} registrados</p></div></div><div class="card-body">
        ${list.rows.length ? html`<div class="table-wrap"><table class="table"><tbody>${list.rows.slice(0, 50).map((b) => html`<tr><td class="nowrap"><strong>${b.day} ${MONTHS[b.month - 1]}</strong></td><td>${person(b)}</td></tr>`)}</tbody></table></div>`
        : emptyState('Ninguém registrou ainda.', 'calendar')}</div></div></div>`);
    const pick = {
      channel: mount(body, '#channel', await channelPicker(ctx, s.channel)),
      role: mount(body, '#role', await rolePicker(ctx, s.roleId, { multiple: false, manageableOnly: true, placeholder: 'Nenhum' })),
    };
    $('#save', body).addEventListener('click', (e) => {
      const data = { channel: pick.channel.getValue() || null, roleId: pick.role.getValue() || null, message: $('#message', body).value.trim() || '🎂 Hoje é aniversário de {user}! Parabéns!', hour: Number($('#hour', body).value) };
      if (!data.channel && !data.roleId) return notify.warning('Escolha o canal do aviso ou o cargo');
      return withLoading(e.currentTarget, () => ctx.saveSettings('birthdays', data), { success: 'Aniversários salvos' });
    });
  }

  async function economyView() {
    const s = await ctx.settings('economy');
    const itemRow = (it = { name: '', price: 100, roleId: null, description: '' }) => html`<div class="row-item">
      <input class="input" data-k="name" style="flex:1;min-width:140px" maxlength="60" placeholder="Nome do item" value="${it.name}">
      <input class="input" data-k="price" type="number" min="1" style="width:120px" value="${it.price}" title="Preço">
      <div class="role-slot" data-role="${it.roleId || ''}"></div>
      <input class="input" data-k="description" style="flex:1;min-width:160px" maxlength="200" placeholder="Descrição (opcional)" value="${it.description || ''}">
      <button class="btn btn-ghost btn-sm" data-remove>${ic('trash')}</button></div>`;
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'economy', 'Economia')}
      <div class="card"><div class="card-head"><div><h3>Economia</h3><p class="muted small">Comandos: <span class="kbd">/saldo</span> <span class="kbd">/daily</span> <span class="kbd">/trabalhar</span> <span class="kbd">/pagar</span> <span class="kbd">/loja</span> <span class="kbd">/ricos</span></p></div></div><div class="card-body">
        <div class="grid grid-2"><div class="field"><label>Nome da moeda</label><input class="input" id="currency" maxlength="30" value="${s.currency}"></div>
        <div class="field"><label>Emoji da moeda</label><input class="input" id="emoji" maxlength="64" value="${s.emoji}"></div></div>
        <div class="grid grid-4" style="margin-top:14px"><div class="field"><label>/daily dá</label><input class="input" id="daily" type="number" min="0" value="${s.daily}"></div>
        <div class="field"><label>/trabalhar: mínimo</label><input class="input" id="workMin" type="number" min="0" value="${s.workMin}"></div>
        <div class="field"><label>/trabalhar: máximo</label><input class="input" id="workMax" type="number" min="0" value="${s.workMax}"></div>
        <div class="field"><label>Intervalo do /trabalhar (min)</label><input class="input" id="workCooldownMinutes" type="number" min="1" value="${s.workCooldownMinutes}"></div></div>
        <div class="field-label" style="margin-top:20px">Loja</div><p class="muted small">Itens com cargo dão o cargo na hora da compra. O cargo precisa estar abaixo do cargo do bot.</p>
        <div class="rows" id="shop">${s.shop.map((it) => itemRow(it))}</div>
        <button class="btn btn-ghost btn-sm" id="addItem">${ic('plus')} Adicionar item</button>
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>
      <div class="card"><div class="card-head"><div><h3>Mais ricos</h3></div><div class="btn-group"><button class="btn btn-ghost" id="adjust">${ic('edit')} Ajustar saldo</button><button class="btn btn-ghost btn-danger" id="reset">${ic('trash')} Zerar tudo</button></div></div><div class="card-body" id="top"></div><div id="pager"></div></div>`);
    const slots = new Map();
    const mountSlots = async () => {
      for (const slot of $$('.role-slot', body)) {
        if (slots.has(slot)) continue;
        const p = await rolePicker(ctx, slot.dataset.role || null, { multiple: false, manageableOnly: true, placeholder: 'Sem cargo' });
        slot.appendChild(p.el); slots.set(slot, p);
      }
    };
    await mountSlots();
    $('#shop', body).addEventListener('click', (e) => { const b = e.target.closest('[data-remove]'); if (b) b.closest('.row-item').remove(); });
    $('#addItem', body).addEventListener('click', async () => { $('#shop', body).insertAdjacentHTML('beforeend', String(itemRow())); await mountSlots(); });
    $('#save', body).addEventListener('click', (e) => {
      const shop = $$('#shop .row-item', body).map((r) => ({ name: $('[data-k=name]', r).value.trim(), price: Number($('[data-k=price]', r).value), roleId: slots.get($('.role-slot', r))?.getValue() || null, description: $('[data-k=description]', r).value.trim() })).filter((i) => i.name);
      if (shop.some((i) => !(i.price >= 1))) return notify.warning('Cada item precisa de um preço maior que zero.');
      const num = (id) => Number($(`#${id}`, body).value);
      const data = { currency: $('#currency', body).value.trim() || 'moedas', emoji: $('#emoji', body).value.trim() || '🪙', daily: num('daily'), workMin: num('workMin'), workMax: num('workMax'), workCooldownMinutes: num('workCooldownMinutes') || 60, shop };
      if (data.workMin > data.workMax) return notify.warning('O mínimo do /trabalhar não pode ser maior que o máximo.');
      return withLoading(e.currentTarget, () => ctx.saveSettings('economy', data), { success: 'Economia salva' });
    });
    let offset = 0;
    const loadTop = async () => {
      const d = await ctx.api.get(`${ctx.base}/community/economy${qs({ offset })}`);
      $('#top', body).innerHTML = String(d.rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Saldo</th></tr></thead><tbody>
        ${d.rows.map((r) => html`<tr><td><strong>${r.position}</strong></td><td>${person(r)}</td><td>${s.emoji} ${fmtNumber(r.balance)}</td></tr>`)}</tbody></table></div>` : emptyState('Ninguém tem dinheiro ainda.', 'star'));
      $('#pager', body).innerHTML = '';
      const pages = Math.ceil(d.total / 25);
      if (pages > 1) $('#pager', body).append(pager({ page: offset / 25 + 1, pages, total: d.total }, (p) => { offset = (p - 1) * 25; loadTop(); }));
    };
    $('#adjust', body).addEventListener('click', () => {
      const search = memberSearch(ctx);
      const m = modal({
        title: 'Ajustar saldo',
        body: html`<div class="field"><label>Membro</label><div id="who"></div></div>
          <div class="grid grid-2"><div class="field"><label>O que fazer</label><select class="select" id="mode"><option value="add">Dar</option><option value="remove">Tirar</option><option value="set">Definir saldo</option></select></div>
          <div class="field"><label>Quantia</label><input class="input" id="amount" type="number" min="0" value="100"></div></div>`,
        actions: [{ label: 'Cancelar' }, { label: 'Aplicar', class: 'btn-primary', onClick: async ({ button, close }) => {
          const userId = search.getValue();
          if (!userId) return notify.warning('Escolha o membro');
          const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/community/economy/adjust`, { user_id: userId, mode: $('#mode', m.root).value, amount: Number($('#amount', m.root).value) }));
          if (r) { notify.success('Saldo atualizado', `${s.emoji} ${fmtNumber(r.balance)}`); close(); loadTop(); }
          return null;
        } }],
      });
      $('#who', m.root).appendChild(search.el);
    });
    $('#reset', body).addEventListener('click', () => {
      const m = modal({
        title: 'Zerar a economia',
        body: html`<p>O saldo de <strong>todos</strong> volta a zero. Não dá para desfazer.</p><div class="field"><label>Digite o nome do servidor para confirmar</label><input class="input" id="confirm" placeholder="${ctx.guild.name}"></div>`,
        actions: [{ label: 'Cancelar' }, { label: 'Zerar tudo', class: 'btn-danger', onClick: async ({ button, close }) => {
          const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/community/economy/reset`, { confirm: $('#confirm', m.root).value }));
          if (r) { notify.success('Economia zerada'); close(); loadTop(); }
        } }],
      });
    });
    await loadTop();
  }

  const views = { starboard: starboardView, birthdays: birthdaysView, economy: economyView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'starboard', label: 'Destaques ⭐' }, { id: 'birthdays', label: 'Aniversários' }, { id: 'economy', label: 'Economia' }], 'starboard', show));
  await show('starboard');
}
