import { html, ic, $, notify, withLoading, fmtNumber, fmtDate, pager, emptyState, toggleRow, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';
import { moduleSwitch } from '../components/moduleSwitch.js';
import { qs } from '../api.js';

const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const statCard = (label, value, iconName, hint = '') => html`<div class="card stat"><div class="stat-icon">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${value}</div>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>`;

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Avaliações', 'Os membros dão de 1 a 5 estrelas e deixam um comentário. As avaliações vão para um canal público e a média aparece aqui. Também pelo comando /avaliar.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const drawSwitch = moduleSwitch(root, ctx, 'reviews', 'Avaliações', 'Desligado, o botão de avaliar avisa que está desligado.');
  const body = $('#tab-body', root);

  async function listView() {
    body.innerHTML = String(html`<div id="stats"></div><div class="card"><div class="card-head"><div><h3>Avaliações</h3></div>
      <select class="select" id="filter" style="max-width:200px"><option value="">Todas as notas</option>${[5, 4, 3, 2, 1].map((n) => html`<option value="${n}">${n} estrela(s)</option>`)}</select></div>
      <div class="card-body" id="list"></div></div>`);
    let page = 1; let filter = '';
    const load = async () => {
      const d = await ctx.api.get(`${ctx.base}/reviews${qs({ page, stars: filter })}`);
      const s = d.summary;
      const max = Math.max(1, ...s.dist);
      $('#stats', body).innerHTML = String(html`<div class="grid grid-3">
        ${statCard('Média geral', s.avg != null ? s.avg.toFixed(1) : '—', 'star', s.avg != null ? stars(Math.round(s.avg)) : 'Sem avaliações')}
        ${statCard('Total de avaliações', fmtNumber(s.total), 'message')}
        ${statCard('Últimos 30 dias', d.month.avg != null ? d.month.avg.toFixed(1) : '—', 'activity', `${fmtNumber(d.month.total)} avaliação(ões)`)}</div>
        <div class="card"><div class="card-head"><div><h3>Distribuição das notas</h3></div></div><div class="card-body" style="display:grid;gap:8px">
          ${[5, 4, 3, 2, 1].map((n) => html`<div style="display:grid;grid-template-columns:90px 1fr 50px;gap:12px;align-items:center;font-size:13px"><span>${n} ★</span>
            <div style="height:8px;background:rgba(255,255,255,.06)"><div style="height:100%;width:${Math.round((s.dist[n - 1] / max) * 100)}%;background:var(--primary-2)"></div></div><span class="muted">${s.dist[n - 1]}</span></div>`)}
        </div></div>`);
      const box = $('#list', body);
      if (!d.rows.length) { box.innerHTML = String(emptyState('Nenhuma avaliação ainda. Publique a mensagem de avaliar na aba "Configurar e publicar".', 'star')); return; }
      box.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Nota</th><th>Membro</th><th>Comentário</th><th>Quando</th><th></th></tr></thead><tbody>
        ${d.rows.map((r) => html`<tr><td class="nowrap" style="color:#f5c542">${stars(r.stars)}</td><td>${r.user_tag || r.user_id}</td>
          <td style="max-width:460px">${r.comment || html`<span class="muted">Sem comentário</span>`}${r.about ? html`<div class="muted small">Sobre: ${r.about}</div>` : ''}</td>
          <td class="nowrap small">${fmtDate(r.created_at)}</td><td><button class="btn btn-ghost btn-sm" data-del="${r.id}" title="Apagar">${ic('trash')}</button></td></tr>`)}</tbody></table></div><div id="pg"></div>`);
      $('#pg', box).replaceWith(pager(d, (p) => { page = p; load(); }));
    };
    $('#filter', body).addEventListener('change', (e) => { filter = e.target.value; page = 1; load(); });
    $('#list', body).addEventListener('click', async (e) => {
      const b = e.target.closest('[data-del]'); if (!b) return;
      if (!(await confirmDialog({ title: 'Apagar avaliação', message: 'Apagar esta avaliação? A mensagem no canal também é apagada.', confirmLabel: 'Apagar', danger: true }))) return;
      if (await withLoading(b, () => ctx.api.del(`${ctx.base}/reviews/${b.dataset.del}`), { success: 'Avaliação apagada' })) load();
    });
    ctx.on('review:new', () => load());
    await load();
  }

  async function setupView() {
    const [s, st] = await Promise.all([ctx.settings('reviews'), ctx.api.get(`${ctx.base}/reviews${qs({ pageSize: 1 })}`)]);
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Como funciona</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Canal onde as avaliações aparecem</label><div id="reviewsChannel"></div><span class="help">Cada avaliação vira uma mensagem com as estrelas.</span></div>
        <div class="field"><label>Pode avaliar de novo depois de (dias)</label><input class="input" id="cooldownDays" type="number" min="0" max="365" value="${s.cooldownDays}"><span class="help">0 = quantas vezes quiser.</span></div>
        <div class="field"><label>Cargo de agradecimento (opcional)</label><div id="rewardRole"></div><span class="help">Quem avaliar ganha este cargo.</span></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Pergunta extra</label><input class="input" id="aboutLabel" maxlength="45" value="${s.aboutLabel}"><span class="help">Aparece se a opção abaixo estiver ligada.</span></div></div>
      ${toggleRow('requireComment', s.requireComment, 'Comentário obrigatório', '')}
      ${toggleRow('askAbout', s.askAbout, 'Fazer a pergunta extra', 'Por exemplo, quem atendeu ou qual produto comprou.')}
      ${toggleRow('showAverage', s.showAverage, 'Mostrar a média na mensagem', 'A mensagem de avaliar mostra a média atualizada.')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Mensagem de avaliar</h3>${st.panelUrl ? html`<p class="small"><a href="${st.panelUrl}" target="_blank" rel="noopener">Ver no Discord ${ic('external')}</a></p>` : ''}</div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${st.published ? 'Atualizar mensagem' : 'Publicar mensagem'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px"><div class="field"><label>Canal</label><div id="panelChannel"></div></div></div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = {
      reviewsChannel: mount(body, '#reviewsChannel', await channelPicker(ctx, s.reviewsChannel)),
      rewardRole: mount(body, '#rewardRole', await rolePicker(ctx, s.rewardRole, { multiple: false, manageableOnly: true, placeholder: 'Nenhum' })),
      panelChannel: mount(body, '#panelChannel', await channelPicker(ctx, s.panelChannel)),
    };
    const editor = await editorFor(ctx, s.panel, { showButtons: false, extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn success">⭐ ${s.buttonLabel}</span></div>` });
    $('#editor', body).appendChild(editor.el);
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue() || null])),
      cooldownDays: Math.max(0, Math.min(365, Number($('#cooldownDays', body).value) || 0)), buttonLabel: $('#buttonLabel', body).value.trim() || 'Avaliar',
      aboutLabel: $('#aboutLabel', body).value.trim() || 'Quem te atendeu? (opcional)', requireComment: $('[name=requireComment]', body).checked,
      askAbout: $('[name=askAbout]', body).checked, showAverage: $('[name=showAverage]', body).checked, panel: editor.getValue(),
    });
    $('#save', body).addEventListener('click', async (e) => { if (await withLoading(e.currentTarget, () => ctx.saveSettings('reviews', collect()), { success: 'Avaliações salvas' })) setupView(); });
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.panelChannel.getValue()) return notify.warning('Escolha o canal da mensagem.');
      if (!(await withLoading(btn, () => ctx.saveSettings('reviews', collect())))) return;
      if (ctx.guild.features?.reviews !== true && await confirmDialog({ title: 'Ligar as avaliações?', message: 'As avaliações estão desligadas. Quer ligar agora?', confirmLabel: 'Ligar' })) {
        await ctx.saveSettings('modules', { reviews: true }); await ctx.refreshGuild(); drawSwitch();
      }
      if (await withLoading(btn, () => ctx.api.post(`${ctx.base}/reviews/publish`), { success: 'Mensagem publicada no Discord' })) setupView();
    });
  }

  const views = { list: listView, setup: setupView };
  const run = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'list', label: 'Avaliações' }, { id: 'setup', label: 'Configurar e publicar' }], 'list', run));
  await run('list');
}
