import { html, ic, $, $$, notify, withLoading, fmtRelative, emptyState, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, mount, moduleDisabledNotice } from '../components/common.js';

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Voz e contadores', 'Calls temporárias, canais que mostram números do servidor no nome e o bot parado numa call.')}
    <div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const permWarn = (st, keys) => {
    const missing = keys.filter((k) => !st.perms[k]);
    const names = { ManageChannels: 'Gerenciar canais', MoveMembers: 'Mover membros', ManageRoles: 'Gerenciar cargos' };
    return missing.length ? html`<div class="callout danger" style="margin-bottom:16px">O bot está sem a permissão ${missing.map((k) => `"${names[k]}"`).join(' e ')}. Sem ela isso não funciona.</div>` : '';
  };

  async function roomsView() {
    const [s, st] = await Promise.all([ctx.settings('tempVoice'), ctx.api.get(`${ctx.base}/voice/status`)]);
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'tempVoice', 'Calls temporárias')}${permWarn(st, ['ManageChannels', 'MoveMembers'])}
      <div class="card"><div class="card-head"><div><h3>Calls temporárias</h3><p class="muted small">Quem entra num canal "Criar sala" ganha uma call própria, apagada quando todo mundo sai. O dono usa <span class="kbd">/call</span> para trocar o nome, limitar, trancar ou expulsar.</p></div></div><div class="card-body">
        <div class="field"><label>Canais "Criar sala"</label><div id="hubChannels"></div>
          <div class="help">Canais de voz onde a pessoa entra para criar a sala. Não tem? <button class="btn btn-ghost btn-sm" id="createHub">${ic('plus')} Criar um agora</button></div></div>
        <div class="field"><label>Categoria das salas novas</label><div id="category"></div><div class="help">Vazio: usa a mesma categoria do canal "Criar sala". As salas copiam as permissões da categoria.</div></div>
        <div class="grid grid-2"><div class="field"><label>Nome da sala</label><input class="input" id="nameTemplate" maxlength="90" value="${s.nameTemplate}"><div class="help"><span class="kbd">{user}</span> = apelido de quem criou</div></div>
        <div class="field"><label>Limite de pessoas</label><input class="input" id="userLimit" type="number" min="0" max="99" value="${s.userLimit}"><div class="help">0 = sem limite</div></div></div>
        ${toggleRow('ownerManage', s.ownerManage, 'O dono pode editar a sala direto no Discord', 'Dá ao dono as permissões de gerenciar, mover e silenciar só na sala dele.')}
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>
      <div class="card"><div class="card-head"><div><h3>Salas abertas agora</h3></div></div><div class="card-body">
        ${st.rooms.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Sala</th><th>Dono</th><th>Pessoas</th><th>Criada</th></tr></thead><tbody>
          ${st.rooms.map((r) => html`<tr><td>${r.name}</td><td>${r.owner || r.owner_id}</td><td>${r.members}</td><td>${fmtRelative(r.created_at)}</td></tr>`)}</tbody></table></div>`
        : emptyState('Nenhuma sala temporária aberta.', 'users')}</div></div>`);
    const pick = {
      hubChannels: mount(body, '#hubChannels', await channelPicker(ctx, s.hubChannels, { multiple: true, kind: 'voice', placeholder: 'Escolha canais de voz' })),
      category: mount(body, '#category', await channelPicker(ctx, s.category, { kind: 'category' })),
    };
    $('#createHub', body).addEventListener('click', async (e) => {
      const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/voice/channels`, { kind: 'hub', category: pick.category.getValue() }));
      if (!r) return;
      await ctx.channels(true);
      await ctx.saveSettings('tempVoice', { hubChannels: [...pick.hubChannels.getValue(), r.id] });
      notify.success('Canal criado', r.name); roomsView();
    });
    $('#save', body).addEventListener('click', (e) => {
      const data = { hubChannels: pick.hubChannels.getValue(), category: pick.category.getValue() || null, nameTemplate: $('#nameTemplate', body).value.trim() || '🔊 Sala de {user}', userLimit: Number($('#userLimit', body).value) || 0, ownerManage: $('[name=ownerManage]', body).checked };
      return withLoading(e.currentTarget, () => ctx.saveSettings('tempVoice', data), { success: 'Calls temporárias salvas' });
    });
  }

  async function countersView() {
    const st = await ctx.api.get(`${ctx.base}/voice/status`);
    const vars = Object.entries(st.variables);
    const row = (item = { channelId: '', template: '' }) => html`<div class="row-item"><div class="channel-slot" style="flex:1;min-width:200px" data-channel="${item.channelId}"></div>
      <input class="input" data-k="template" style="flex:1;min-width:200px" maxlength="90" value="${item.template}" placeholder="👥 Membros: {members}">
      <span class="muted small" data-preview style="min-width:140px"></span><button class="btn btn-ghost btn-sm" data-remove title="Remover">${ic('trash')}</button></div>`;
    body.innerHTML = String(html`${moduleDisabledNotice(ctx, 'counters', 'Canais contadores')}${permWarn(st, ['ManageChannels'])}
      <div class="card"><div class="card-head"><div><h3>Canais contadores</h3><p class="muted small">O nome do canal mostra um número do servidor e se atualiza sozinho a cada 10 minutos (limite do Discord).</p></div>
        <button class="btn btn-ghost" id="createCounter">${ic('plus')} Criar canal contador</button></div><div class="card-body">
        <div class="callout" style="margin-bottom:14px">Variáveis: ${vars.map(([k, l]) => html`<span class="kbd" title="${l}">{${k}}</span> `)}<div class="muted small" style="margin-top:6px">${vars.map(([k, l]) => `${l}: ${Number(st.values[k] || 0).toLocaleString('pt-BR')}`).join(' · ')}</div></div>
        <div class="rows" id="items">${st.counters.map((c) => row(c))}</div>
        <button class="btn btn-ghost btn-sm" id="add">${ic('plus')} Adicionar contador</button>
      </div><div class="modal-foot"><button class="btn btn-ghost" id="refresh">${ic('refresh')} Atualizar nomes agora</button><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const slots = new Map();
    const render = (t) => t.replace(/\{(\w+)\}/g, (m, k) => (k in st.values ? Number(st.values[k]).toLocaleString('pt-BR') : m)).slice(0, 100);
    const preview = (r) => { $('[data-preview]', r).textContent = `→ ${render($('[data-k=template]', r).value) || '—'}`; };
    const mountSlots = async () => {
      for (const slot of $$('.channel-slot', body)) {
        if (slots.has(slot)) continue;
        const p = await channelPicker(ctx, slot.dataset.channel || null, { kind: 'voice', placeholder: 'Canal' });
        slot.appendChild(p.el); slots.set(slot, p);
      }
      $$('#items .row-item', body).forEach(preview);
    };
    await mountSlots();
    $('#items', body).addEventListener('input', (e) => { const r = e.target.closest('.row-item'); if (r) preview(r); });
    $('#items', body).addEventListener('click', (e) => { const b = e.target.closest('[data-remove]'); if (b) b.closest('.row-item').remove(); });
    $('#add', body).addEventListener('click', async () => { $('#items', body).insertAdjacentHTML('beforeend', String(row())); await mountSlots(); });
    const collect = () => $$('#items .row-item', body).map((r) => ({ channelId: slots.get($('.channel-slot', r))?.getValue() || '', template: $('[data-k=template]', r).value.trim() })).filter((i) => i.channelId || i.template);
    $('#createCounter', body).addEventListener('click', async (e) => {
      const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/voice/channels`, { kind: 'counter', template: '👥 Membros: {members}' }));
      if (!r) return;
      await ctx.channels(true);
      await ctx.saveSettings('counters', { items: [...collect(), { channelId: r.id, template: '👥 Membros: {members}' }] });
      notify.success('Canal contador criado', 'Ninguém consegue entrar nele: serve só para mostrar o número.'); countersView();
    });
    $('#save', body).addEventListener('click', (e) => {
      const items = collect();
      if (items.some((i) => !i.channelId || !i.template)) return notify.warning('Em cada contador, escolha o canal e escreva o nome.');
      return withLoading(e.currentTarget, () => ctx.saveSettings('counters', { items }), { success: 'Contadores salvos' });
    });
    $('#refresh', body).addEventListener('click', async (e) => {
      const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/voice/counters/refresh`, {}));
      if (!r) return;
      const failed = r.results.filter((x) => x.status === 'failed' || x.status === 'missing').length;
      if (failed) notify.warning('Alguns não atualizaram', 'Verifique se o canal existe e se o bot pode gerenciá-lo. O Discord também limita a 2 trocas de nome a cada 10 minutos.');
      else notify.success('Contadores atualizados');
    });
  }

  async function stayView() {
    const st = await ctx.api.get(`${ctx.base}/voice/stay`);
    const state = !st.enabled ? html`<span class="badge">Desligado</span>`
      : st.ok ? html`<span class="badge success">Na call: ${st.connectedName}</span> ${st.muted && st.deafened ? html`<span class="badge">🔇 Mutado e surdo</span>` : ''}`
      : st.problem ? html`<span class="badge danger">Não entrou</span>` : html`<span class="badge warning">Entrando…</span>`;
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Bot na call</h3><p class="muted small">O bot fica parado na call escolhida, com o microfone e o áudio desligados. Não fala nem escuta nada. Se alguém tirar ou mover o bot, ele volta sozinho.</p></div><div>${state}</div></div><div class="card-body">
        ${st.problem && st.enabled ? html`<div class="callout danger" style="margin-bottom:14px">Problema: ${st.problem}.</div>` : ''}
        ${toggleRow('enabled', st.enabled, 'Deixar o bot na call', 'Desligue para o bot sair da call.')}
        <div class="field" style="margin-top:14px"><label>Call</label><div id="stayChannel"></div><div class="help">O bot precisa ver a call e ter a permissão "Conectar" nela.</div></div>
      </div><div class="modal-foot"><button class="btn btn-ghost" id="rejoin">${ic('refresh')} Entrar de novo agora</button><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = mount(body, '#stayChannel', await channelPicker(ctx, st.channelId, { kind: 'voice', placeholder: 'Escolha a call' }));
    $('#save', body).addEventListener('click', async (e) => {
      const enabled = $('[name=enabled]', body).checked;
      const channel = pick.getValue() || null;
      if (enabled && !channel) return notify.warning('Escolha a call em que o bot vai ficar.');
      const ok = await withLoading(e.currentTarget, async () => {
        await ctx.saveSettings('voiceStay', { channel });
        if (enabled !== st.enabled) {
          await ctx.saveSettings('modules', { voiceStay: enabled });
          if (ctx.guild.features) ctx.guild.features.voiceStay = enabled;
        }
        return true;
      }, { success: enabled ? 'Salvo. O bot vai entrar na call.' : 'Salvo. O bot vai sair da call.' });
      if (ok) setTimeout(() => stayView().catch(() => {}), 2500);
    });
    $('#rejoin', body).addEventListener('click', async (e) => {
      const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/voice/stay/apply`, {}));
      if (r) { notify.success(r.ok ? 'O bot está na call' : 'Pedido enviado ao Discord'); stayView(); }
    });
  }

  const views = { rooms: roomsView, counters: countersView, stay: stayView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'rooms', label: 'Calls temporárias' }, { id: 'counters', label: 'Contadores' }, { id: 'stay', label: 'Bot na call' }], 'rooms', show));
  await show('rooms');
}
