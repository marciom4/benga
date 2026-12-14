import { html, ic, $, $$, notify, withLoading, fmtNumber, emptyState, toggleRow, avatar, modal, copyText, pager } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, moduleDisabledNotice, memberSearch } from '../components/common.js';
import { qs } from '../api.js';

const fmtMin = (m) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`);
const xpForNext = (l) => 5 * l * l + 50 * l + 100;
const totalFor = (level) => { let t = 0; for (let l = 0; l < level; l++) t += xpForNext(l); return t; };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Níveis', 'XP por mensagem e por tempo em call, cargos de recompensa por nível e ranking. Comandos: /rank, /top e /xp (equipe).')}
    ${moduleDisabledNotice(ctx, 'levels', 'Níveis e XP')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function rankingView() {
    let by = 'xp';
    let offset = 0;
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Ranking</h3></div>
      <div class="btn-group"><select class="select" id="by" style="width:auto"><option value="xp">XP</option><option value="messages">Mensagens</option><option value="voice">Tempo em call</option></select>
      <button class="btn btn-ghost" id="adjust">${ic('edit')} Ajustar XP de um membro</button></div></div>
      <div class="card-body" id="list"></div><div id="pager"></div></div>`);
    const load = async () => {
      const data = await ctx.api.get(`${ctx.base}/levels/leaderboard${qs({ by, offset, limit: 25 })}`);
      const list = $('#list', body);
      if (!data.rows.length) { list.innerHTML = String(emptyState('Ninguém tem XP ainda. Ligue o módulo e o XP começa a contar nas próximas mensagens.', 'star')); $('#pager', body).innerHTML = ''; return; }
      list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Membro</th><th>Nível</th><th>Progresso</th><th>XP</th><th>Mensagens</th><th>Em call</th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td class="nowrap"><strong>${r.position}</strong></td>
          <td><div class="user-cell">${avatar(r.avatar, r.name || r.user_id)}<div><strong>${r.name || 'Saiu do servidor'}</strong><div class="muted small mono">${r.username || r.user_id}</div></div></div></td>
          <td><span class="badge success">${r.level}</span></td>
          <td style="min-width:160px"><div class="progress"><div style="width:${Math.floor((r.current / r.needed) * 100)}%"></div></div><span class="muted small">${fmtNumber(r.current)} / ${fmtNumber(r.needed)}</span></td>
          <td>${fmtNumber(r.xp)}</td><td>${fmtNumber(r.messages)}</td><td class="nowrap">${fmtMin(r.voice_minutes)}</td></tr>`)}</tbody></table></div>`);
      const pages = Math.ceil(data.total / 25);
      $('#pager', body).innerHTML = '';
      if (pages > 1) $('#pager', body).append(pager({ page: offset / 25 + 1, pages, total: data.total }, (p) => { offset = (p - 1) * 25; load(); }));
    };
    $('#by', body).addEventListener('change', (e) => { by = e.target.value; offset = 0; load(); });
    $('#adjust', body).addEventListener('click', () => adjustModal(load));
    ctx.on('level:up', () => load());
    await load();
  }

  function adjustModal(onDone) {
    const search = memberSearch(ctx);
    const m = modal({
      title: 'Ajustar XP',
      body: html`<div class="field"><label>Membro</label><div id="who"></div></div>
        <div class="form-grid"><div class="field"><label>Ação</label><select class="select" id="mode"><option value="add">Dar XP</option><option value="remove">Tirar XP</option><option value="level">Colocar no nível</option><option value="reset">Zerar</option></select></div>
        <div class="field"><label id="amountLabel">Quantidade</label><input class="input" type="number" id="amount" min="0" value="100"></div></div>`,
      actions: [{ label: 'Cancelar' }, {
        label: 'Aplicar', class: 'btn-primary', onClick: async ({ button, close }) => {
          const userId = search.getValue();
          if (!userId) return notify.warning('Escolha o membro');
          const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/levels/adjust`, { user_id: userId, mode: $('#mode', m.root).value, amount: Number($('#amount', m.root).value) }));
          if (r) { notify.success('XP ajustado', `Agora no nível ${r.level}`); close(); onDone(); }
        },
      }],
    });
    $('#who', m.root).replaceWith(search.el);
    $('#mode', m.root).addEventListener('change', (e) => {
      $('#amount', m.root).closest('.field').style.display = e.target.value === 'reset' ? 'none' : '';
      $('#amountLabel', m.root).textContent = e.target.value === 'level' ? 'Nível' : 'Quantidade';
    });
  }

  async function settingsView() {
    const s = await ctx.settings('levels');
    const rewardRow = (r = {}) => html`<div class="row-item reward"><span class="muted">Nível</span><input class="input" type="number" min="1" max="1000" value="${r.level || ''}" data-k="level" style="width:90px"><span class="muted">ganha</span><div class="role-slot" data-role="${r.roleId || ''}"></div><button class="btn btn-ghost btn-xs" data-remove>${ic('trash')}</button></div>`;
    const multRow = (r = {}) => html`<div class="row-item mult"><span class="muted">Quem tem</span><div class="role-slot" data-role="${r.roleId || ''}"></div><span class="muted">ganha</span><input class="input" type="number" min="0" max="10" step="0.1" value="${r.multiplier ?? 2}" data-k="multiplier" style="width:90px"><span class="muted">x mais XP</span><button class="btn btn-ghost btn-xs" data-remove>${ic('trash')}</button></div>`;
    body.innerHTML = String(html`
      <div class="card"><div class="card-head"><div><h3>Como ganhar XP</h3><p>Cada mensagem dá um XP aleatório entre o mínimo e o máximo, uma vez por intervalo (evita farmar com spam). Em call, ganha por minuto se tiver pelo menos 2 pessoas e não estiver com o som desligado.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>XP mínimo por mensagem</label><input class="input" type="number" id="xpMin" min="0" max="1000" value="${s.xpMin}"></div>
        <div class="field"><label>XP máximo por mensagem</label><input class="input" type="number" id="xpMax" min="0" max="1000" value="${s.xpMax}"></div>
        <div class="field"><label>Intervalo entre mensagens que dão XP</label><select class="select" id="cooldownSeconds">${[[0, 'Sem intervalo'], [15, '15 segundos'], [30, '30 segundos'], [60, '1 minuto'], [120, '2 minutos'], [300, '5 minutos']].map(([v, l]) => html`<option value="${v}" ${v === s.cooldownSeconds ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field"><label>XP por minuto em call</label><input class="input" type="number" id="voiceXpPerMinute" min="0" max="100" value="${s.voiceXpPerMinute}"><span class="help">0 = call não dá XP.</span></div>
        <div class="field"><label>Canais sem XP</label><div id="ignoredChannels"></div></div>
        <div class="field"><label>Cargos sem XP</label><div id="ignoredRoles"></div></div>
      </div><p class="muted small" style="margin-top:10px">Nível 5 ≈ ${fmtNumber(totalFor(5))} XP · nível 10 ≈ ${fmtNumber(totalFor(10))} XP · nível 20 ≈ ${fmtNumber(totalFor(20))} XP · nível 50 ≈ ${fmtNumber(totalFor(50))} XP</p></div></div>

      <div class="card"><div class="card-head"><div><h3>Cargos de recompensa</h3><p>O membro ganha o cargo quando chega ao nível.</p></div><button class="btn btn-ghost" id="addReward">${ic('plus')} Adicionar</button></div><div class="card-body">
        <div id="rewards" class="rows">${s.rewards.map(rewardRow)}</div>
        ${toggleRow('stackRewards', s.stackRewards, 'Acumular cargos', 'Ligado: o membro fica com todos os cargos que já ganhou. Desligado: fica só com o do maior nível.')}
      </div></div>

      <div class="card"><div class="card-head"><div><h3>Multiplicadores</h3><p>Ex.: quem dá boost no servidor ganha 2x mais XP. Vale o maior multiplicador que o membro tiver.</p></div><button class="btn btn-ghost" id="addMult">${ic('plus')} Adicionar</button></div><div class="card-body">
        <div id="mults" class="rows">${s.multipliers.map(multRow)}</div></div></div>

      <div class="card"><div class="card-head"><div><h3>Aviso de nível</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Onde avisar</label><select class="select" id="announce">${[['same', 'No canal da mensagem'], ['channel', 'Num canal fixo'], ['dm', 'Na DM do membro'], ['off', 'Não avisar']].map(([v, l]) => html`<option value="${v}" ${v === s.announce ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field" id="announceChannelField"><label>Canal dos avisos</label><div id="announceChannel"></div></div>
      </div><div class="field" style="margin-top:12px"><label>Mensagem</label><input class="input" id="levelUpMessage" maxlength="500" value="${s.levelUpMessage}"><span class="help">Variáveis: {user} (menção), {user.name}, {level}, {server}.</span></div>
      </div></div>

      <div class="card"><div class="card-head"><div><h3>Ranking público</h3></div></div><div class="card-body">
        ${toggleRow('publicLeaderboard', s.publicLeaderboard, 'Mostrar o ranking numa página pública do site', 'Qualquer pessoa com o link vê o nome, a foto e o nível dos 100 primeiros.')}
        <div style="display:flex;gap:10px;align-items:center;margin-top:10px"><code id="publicUrl">${location.origin}/ranking/${ctx.guildId}</code><button class="btn btn-ghost btn-xs" id="copyUrl">${ic('copy')} Copiar</button><a class="btn btn-ghost btn-xs" href="/ranking/${ctx.guildId}" target="_blank" rel="noopener">${ic('external')} Abrir</a></div>
      </div><div class="modal-foot"><button class="btn btn-danger btn-ghost" id="resetAll">${ic('trash')} Zerar o XP de todos</button><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);

    const pick = {
      ignoredChannels: mount(body, '#ignoredChannels', await channelPicker(ctx, s.ignoredChannels, { multiple: true, kind: 'any' })),
      ignoredRoles: mount(body, '#ignoredRoles', await rolePicker(ctx, s.ignoredRoles)),
      announceChannel: mount(body, '#announceChannel', await channelPicker(ctx, s.announceChannel)),
    };
    const slots = new Map();
    const mountSlots = async (container) => {
      for (const slot of $$('.role-slot', container)) {
        if (slots.has(slot)) continue;
        const p = await rolePicker(ctx, slot.dataset.role || null, { multiple: false, manageableOnly: true, placeholder: 'Escolha o cargo' });
        slot.appendChild(p.el);
        slots.set(slot, p);
      }
    };
    const wireRows = (container) => container.addEventListener('click', (e) => { const b = e.target.closest('[data-remove]'); if (b) b.closest('.row-item').remove(); });
    wireRows($('#rewards', body)); wireRows($('#mults', body));
    await mountSlots(body);
    $('#addReward', body).addEventListener('click', async () => { $('#rewards', body).insertAdjacentHTML('beforeend', String(rewardRow())); await mountSlots($('#rewards', body)); });
    $('#addMult', body).addEventListener('click', async () => { $('#mults', body).insertAdjacentHTML('beforeend', String(multRow())); await mountSlots($('#mults', body)); });
    const showChannel = () => { $('#announceChannelField', body).style.display = $('#announce', body).value === 'channel' ? '' : 'none'; };
    $('#announce', body).addEventListener('change', showChannel); showChannel();
    $('#copyUrl', body).addEventListener('click', async () => { await copyText($('#publicUrl', body).textContent); notify.success('Link copiado'); });

    $('#save', body).addEventListener('click', (e) => {
      const rewards = $$('#rewards .row-item', body).map((row) => ({ level: Number($('[data-k=level]', row).value), roleId: slots.get($('.role-slot', row))?.getValue() })).filter((r) => r.level || r.roleId);
      const multipliers = $$('#mults .row-item', body).map((row) => ({ roleId: slots.get($('.role-slot', row))?.getValue(), multiplier: Number($('[data-k=multiplier]', row).value) })).filter((r) => r.roleId);
      if (rewards.some((r) => !r.level || !r.roleId)) return notify.warning('Em cada recompensa, preencha o nível e o cargo.');
      const data = {
        xpMin: Number($('#xpMin', body).value), xpMax: Number($('#xpMax', body).value), cooldownSeconds: Number($('#cooldownSeconds', body).value),
        voiceXpPerMinute: Number($('#voiceXpPerMinute', body).value), ignoredChannels: pick.ignoredChannels.getValue(), ignoredRoles: pick.ignoredRoles.getValue(),
        rewards, multipliers, stackRewards: $('[name=stackRewards]', body).checked, announce: $('#announce', body).value, announceChannel: pick.announceChannel.getValue(),
        levelUpMessage: $('#levelUpMessage', body).value.trim() || '🎉 {user} subiu para o nível {level}!', publicLeaderboard: $('[name=publicLeaderboard]', body).checked,
      };
      if (data.xpMin > data.xpMax) return notify.warning('O XP mínimo não pode ser maior que o máximo.');
      if (data.announce === 'channel' && !data.announceChannel) return notify.warning('Escolha o canal dos avisos.');
      return withLoading(e.currentTarget, () => ctx.saveSettings('levels', data), { success: 'Níveis salvos' });
    });
    $('#resetAll', body).addEventListener('click', () => {
      const m = modal({
        title: 'Zerar o XP de todos',
        body: html`<p>Todo o XP, nível, mensagens e tempo em call contados pelo sistema de níveis serão apagados. <strong>Não dá para desfazer.</strong> Os cargos de recompensa já dados continuam com os membros.</p>
          <div class="field"><label>Digite o nome do servidor para confirmar</label><input class="input" id="confirm" placeholder="${ctx.guild.name}"></div>`,
        actions: [{ label: 'Cancelar' }, { label: 'Zerar tudo', class: 'btn-danger', onClick: async ({ button, close }) => {
          const r = await withLoading(button, () => ctx.api.post(`${ctx.base}/levels/reset`, { confirm: $('#confirm', m.root).value }));
          if (r) { notify.success('XP zerado', `${r.removed} membros`); close(); }
        } }],
      });
    });
  }

  const views = { ranking: rankingView, settings: settingsView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'ranking', label: 'Ranking' }, { id: 'settings', label: 'Configurar' }], 'ranking', show));
  await show('ranking');
}
