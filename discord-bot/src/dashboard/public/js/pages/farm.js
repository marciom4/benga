import { html, ic, $, $$, notify, withLoading, fmtDate, fmtRelative, fmtNumber, pager, emptyState, statusBadge, debounce, toggleRow, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';
import { qs } from '../api.js';

const statCard = (label, value, iconName, cls = '') => html`<div class="card stat"><div class="stat-icon ${cls}">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${fmtNumber(value || 0)}</div></div>`;
const PERIODS = { daily: 'Diário (zera todo dia)', weekly: 'Semanal', monthly: 'Mensal (zera no dia 1)' };
const DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const day = (ms) => new Date(ms).toLocaleDateString('pt-BR');

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Farm', 'Cada membro ganha um canal de farm só dele. Lá ele registra o que farmou com a print, a equipe confere e o contador soma a meta do período.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  const drawSwitch = () => {
    const on = ctx.guild.features?.farm === true;
    $('#switch', root).innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow('module-farm', on, `Farm ${on ? 'ligado' : 'desligado'}`, 'Desligado, os botões do farm no Discord avisam que está desligado.')}</div></div>`);
    $('[name=module-farm]', root).addEventListener('change', async (e) => {
      try { await ctx.saveSettings('modules', { farm: e.target.checked }); await ctx.refreshGuild(); drawSwitch(); } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  drawSwitch();

  // ───────────── Ranking ─────────────
  async function rankingView() {
    let offset = 0;
    body.innerHTML = String(html`<div class="grid grid-4" id="counts" style="margin-bottom:18px"></div>
      <div class="card"><div class="card-head"><div><h3 id="ptitle">Ranking</h3><p class="muted small">Só conta o que a equipe aprovou.</p></div>
        <div class="btn-group"><button class="btn btn-ghost" id="prev">← Anterior</button><button class="btn btn-ghost" id="next">Próximo →</button></div></div>
      <div class="card-body" id="table"></div></div>`);
    const st = await ctx.api.get(`${ctx.base}/farm/status`);
    const c = st.counts;
    $('#counts', body).innerHTML = String(html`${statCard('Canais de farm', st.channels, 'users')}${statCard('Registros no período', c.total, 'layers')}${statCard('Aguardando a equipe', c.pending, 'clock', 'warning')}${statCard('Aprovados no período', c.approved, 'check', 'success')}`);
    const load = async () => {
      const r = await ctx.api.get(`${ctx.base}/farm/ranking${qs({ offset })}`);
      $('#ptitle', body).textContent = `Ranking ${offset === 0 ? 'atual' : ''} (${day(r.period.start)} a ${day(r.period.end - 1)})`;
      $('#next', body).disabled = offset === 0;
      const table = $('#table', body);
      if (!r.rows.length) { table.innerHTML = String(emptyState('Ninguém tem farm aprovado neste período.', 'layers')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th>
        ${r.items.map((it) => html`<th>${it.emoji || ''} ${it.name}${it.goal ? html`<div class="subtle small">meta ${fmtNumber(it.goal)}</div>` : ''}</th>`)}
        ${r.goals ? html`<th>Metas</th>` : ''}</tr></thead><tbody>
        ${r.rows.map((u, i) => html`<tr><td>${i + 1}</td><td><strong>${u.user_tag || u.user_id}</strong><div class="subtle small">${u.user_id}</div></td>
          ${r.items.map((it) => { const v = u.items[it.name] || 0; return html`<td><span class="${it.goal && v >= it.goal ? 'badge success' : ''}">${fmtNumber(v)}</span></td>`; })}
          ${r.goals ? html`<td><span class="badge ${u.goalsMet >= r.goals ? 'success' : 'warning'}">${u.goalsMet}/${r.goals}</span></td>` : ''}</tr>`)}
      </tbody></table></div>`);
    };
    $('#prev', body).addEventListener('click', () => { offset += 1; load(); });
    $('#next', body).addEventListener('click', () => { if (offset > 0) { offset -= 1; load(); } });
    await load();
  }

  // ───────────── Registros ─────────────
  async function entriesView() {
    let status = 'pending';
    let search = '';
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group">
        <select class="select" id="status" style="width:auto"><option value="pending">Aguardando a equipe</option><option value="approved">Aprovados</option><option value="rejected">Recusados</option><option value="">Todos</option></select>
        <input class="input" id="search" placeholder="Buscar por membro, ID ou item" style="width:300px"></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/farm/entries${qs({ page, status, search })}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState(status === 'pending' ? 'Nenhum farm aguardando a equipe.' : 'Nenhum registro encontrado.', 'layers')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Item</th><th>Quantidade</th><th>Status</th><th>Quando</th><th></th></tr></thead><tbody>
        ${data.rows.map((e) => html`<tr><td>${e.id}</td><td><strong>${e.user_tag || e.user_id}</strong><div class="subtle small">${e.user_id}</div></td>
          <td>${e.item}${e.note ? html`<div class="subtle small">${e.note}</div>` : ''}</td><td><strong>${fmtNumber(e.quantity)}</strong></td>
          <td>${statusBadge(e.status)}${e.reviewer_tag ? html`<div class="subtle small">${e.reviewer_tag}</div>` : ''}</td>
          <td title="${fmtDate(e.created_at)}">${fmtRelative(e.created_at)}</td>
          <td class="actions">${e.message_id ? html`<a class="btn btn-ghost btn-xs" href="https://discord.com/channels/${ctx.guildId}/${e.channel_id}/${e.message_id}" target="_blank" rel="noopener" title="Ver a print no Discord">${ic('external')}</a>` : ''}
            ${e.status === 'pending' ? html`<button class="btn btn-primary btn-xs" data-ok="${e.id}">${ic('check')} Aprovar</button><button class="btn btn-danger btn-xs" data-no="${e.id}">${ic('x')}</button>` : ''}</td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = async (ev) => {
        const b = ev.target.closest('[data-ok],[data-no]');
        if (!b) return;
        const ok = b.hasAttribute('data-ok');
        const id = b.dataset.ok || b.dataset.no;
        if (await withLoading(b, () => ctx.api.post(`${ctx.base}/farm/entries/${id}/decide`, { status: ok ? 'approved' : 'rejected' }), { success: ok ? 'Farm aprovado' : 'Farm recusado' })) load(data.page);
      };
    };
    $('#status', body).addEventListener('change', (e) => { status = e.target.value; load(); });
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    ctx.on('farm:new', () => load());
    ctx.on('farm:updated', () => load());
    await load();
  }

  // ───────────── Configurar ─────────────
  async function setupView() {
    const [s, st] = await Promise.all([ctx.settings('farm'), ctx.api.get(`${ctx.base}/farm/status`)]);
    let items = s.items.map((i) => ({ ...i }));
    body.innerHTML = String(html`${st.problems.length ? html`<div class="callout warning" style="margin-bottom:16px"><strong>Falta configurar:</strong><ul style="margin:6px 0 0 18px">${st.problems.map((p) => html`<li>${p}</li>`)}</ul></div>` : ''}
      <div class="card"><div class="card-head"><div><h3>Itens e metas</h3><p class="muted small">O que os membros farmam e a meta de cada um por período (0 = sem meta). Até 25 itens.</p></div>
        <button class="btn btn-ghost" id="addItem">${ic('plus')} Item</button></div><div class="card-body" id="items"></div></div>
      <div class="card"><div class="card-head"><div><h3>Como funciona</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Período da meta</label><select class="select" id="period">${Object.entries(PERIODS).map(([k, l]) => html`<option value="${k}" ${s.period === k ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field"><label>A semana começa na</label><select class="select" id="resetDay">${DAYS.map((d, i) => html`<option value="${i + 1}" ${s.resetDay === i + 1 ? 'selected' : ''}>${d}</option>`)}</select><span class="help">Só para o período semanal. Usa o fuso de Configurações.</span></div>
        <div class="field"><label>Categoria dos canais de farm</label><div id="category"></div></div>
        <div class="field"><label>Nome do canal</label><input class="input" id="channelName" maxlength="60" value="${s.channelName}"><span class="help">Use {nome} (apelido) ou {user}. Ex.: farm-{nome}</span></div>
        <div class="field"><label>Equipe do farm</label><div id="staffRoles"></div><span class="help">Vê todos os canais de farm e aprova os registros.</span></div>
        <div class="field"><label>Canal de registros e resumos</label><div id="logChannel"></div><span class="help">Recebe cópia de cada registro e o ranking quando o período vira.</span></div>
      </div>${toggleRow('requireApproval', s.requireApproval, 'A equipe precisa aprovar', 'Desligado, cada registro soma na hora.')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Mensagem do farm</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar mensagem' : 'Publicar mensagem'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Canal</label><div id="panelChannel"></div></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Emoji do botão</label><input class="input" id="buttonEmoji" maxlength="64" value="${s.buttonEmoji}"></div>
      </div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);

    const box = $('#items', body);
    const syncItems = () => { $$('[data-item]', box).forEach((row) => { const it = items[Number(row.dataset.item)]; it.emoji = $('[data-k=emoji]', row).value.trim(); it.name = $('[data-k=name]', row).value.trim(); it.goal = Math.max(0, Number($('[data-k=goal]', row).value) || 0); }); };
    const drawItems = () => {
      box.innerHTML = String(html`${items.map((it, i) => html`<div class="row-item" data-item="${i}">
        <input class="input" data-k="emoji" style="width:70px" maxlength="64" value="${it.emoji || ''}" placeholder="Emoji">
        <input class="input" data-k="name" style="flex:1" maxlength="50" value="${it.name}" placeholder="Ex.: Maconha, Dinheiro sujo, Peças">
        <label class="small subtle">Meta</label><input class="input" data-k="goal" type="number" min="0" style="width:130px" value="${it.goal}">
        <button class="btn btn-ghost btn-sm" data-del title="Remover">${ic('trash')}</button></div>`)}`);
    };
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (!b) return; syncItems(); if (items.length <= 1) return notify.warning('Deixe pelo menos um item.'); items.splice(Number(b.closest('[data-item]').dataset.item), 1); drawItems(); });
    $('#addItem', body).addEventListener('click', () => { syncItems(); if (items.length >= 25) return notify.warning('Máximo de 25 itens.'); items.push({ name: '', emoji: '', goal: 0 }); drawItems(); });
    drawItems();

    const pick = {
      category: mount(body, '#category', await channelPicker(ctx, s.category, { kind: 'category' })),
      logChannel: mount(body, '#logChannel', await channelPicker(ctx, s.logChannel)),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
      staffRoles: mount(body, '#staffRoles', await rolePicker(ctx, s.staffRoles)),
    };
    const editor = await editorFor(ctx, s.panel, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn success">${$('#buttonEmoji', body)?.value || ''} ${$('#buttonLabel', body)?.value || 'Abrir meu farm'}</span></div>`,
    });
    $('#editor', body).appendChild(editor.el);
    $$('#buttonLabel, #buttonEmoji', body).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
    const collect = () => {
      syncItems();
      return {
        ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || (Array.isArray(s[k]) ? [] : null)])),
        items: items.filter((i) => i.name), period: $('#period', body).value, resetDay: Number($('#resetDay', body).value),
        channelName: $('#channelName', body).value.trim() || 'farm-{nome}', requireApproval: $('[name=requireApproval]', body).checked,
        panel: editor.getValue(), buttonLabel: $('#buttonLabel', body).value.trim() || 'Abrir meu farm', buttonEmoji: $('#buttonEmoji', body).value.trim(),
      };
    };
    $('#save', body).addEventListener('click', async (e) => {
      if (await withLoading(e.currentTarget, () => ctx.saveSettings('farm', collect()), { success: 'Farm salvo' })) setupView();
    });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da mensagem.');
      if (!(await withLoading(btn, () => ctx.saveSettings('farm', collect())))) return;
      if (ctx.guild.features?.farm !== true && await confirmDialog({ title: 'Ligar o farm?', message: 'O farm está desligado. Quer ligar agora? Desligado, o botão não funciona.', confirmLabel: 'Ligar' })) {
        await ctx.saveSettings('modules', { farm: true }); await ctx.refreshGuild(); drawSwitch();
      }
      const r = await withLoading(btn, () => ctx.api.post(`${ctx.base}/farm/publish`), { success: 'Mensagem publicada no Discord' });
      if (r) setupView();
    });
  }

  const views = { ranking: rankingView, entries: entriesView, setup: setupView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'ranking', label: 'Contador e ranking' }, { id: 'entries', label: 'Registros' }, { id: 'setup', label: 'Configurar e publicar' }], 'ranking', show));
  await show('ranking');
}
