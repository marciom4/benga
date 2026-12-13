import { html, ic, $, $$, notify, withLoading, fmtDate, fmtRelative, fmtNumber, emptyState, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, moduleDisabledNotice } from '../components/common.js';
import { qs } from '../api.js';

const SEVERITY = { baixa: ['Baixa', ''], media: ['Média', 'warning'], alta: ['Alta', 'danger'] };
const KIND = { answer: 'Resposta', flag: 'Alerta', test: 'Teste no painel' };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Inteligência artificial', 'Um assistente com Claude que responde dúvidas, analisa mensagens e ajuda a equipe.')}
    ${moduleDisabledNotice(ctx, 'ai', 'Inteligência artificial')}<div id="status"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  async function loadStatus() {
    const s = await ctx.api.get(`${ctx.base}/ai/stats`);
    const used = s.today.requests;
    const pct = Math.min(100, Math.round((used / s.limit) * 100));
    $('#status', root).innerHTML = String(html`
      ${s.configured ? '' : html`<div class="callout warning" style="margin-bottom:18px">${ic('key')} A IA ainda não está ligada no bot: falta a variável <strong>ANTHROPIC_API_KEY</strong> no <code>.env</code> do bot (Discloud). Você pode deixar tudo configurado aqui enquanto isso.</div>`}
      <div class="grid grid-4" style="margin-bottom:18px">
        <div class="card stat"><div class="stat-icon">${ic('zap')}</div><div class="label">Usos hoje</div><div class="value">${fmtNumber(used)} <span class="muted" style="font-size:14px">/ ${fmtNumber(s.limit)}</span></div>
          <div class="progress" style="margin-top:8px"><div style="width:${pct}%"></div></div></div>
        <div class="card stat"><div class="stat-icon">${ic('activity')}</div><div class="label">Tokens hoje (entrada)</div><div class="value">${fmtNumber(s.today.input_tokens)}</div></div>
        <div class="card stat"><div class="stat-icon">${ic('send')}</div><div class="label">Tokens hoje (saída)</div><div class="value">${fmtNumber(s.today.output_tokens)}</div></div>
        <div class="card stat"><div class="stat-icon ${s.configured ? 'success' : 'warning'}">${ic('bot')}</div><div class="label">Situação</div>
          <div class="value" style="font-size:18px">${s.configured ? 'Conectada' : 'Sem chave'}</div><div class="hint">${s.model}</div></div>
      </div>`);
  }

  async function settingsView() {
    const s = await ctx.settings('ai');
    body.innerHTML = String(html`
      <div class="card"><div class="card-head"><div><h3>Responder dúvidas</h3><p>A IA responde quando alguém menciona o bot, ou perguntas (com "?") nos canais escolhidos. Qualquer membro também pode usar <code>/ia perguntar</code>.</p></div></div><div class="card-body">
        ${toggleRow('replyOnMention', s.replyOnMention, 'Responder quando mencionarem o bot', 'Ex.: "@Bot como faço o set?" em qualquer canal.')}
        <div class="form-grid" style="margin-top:14px">
          <div class="field"><label>Canais de dúvidas</label><div id="answerChannels"></div><span class="help">Nesses canais a IA responde toda pergunta, sem precisar mencionar. Escolher uma categoria vale para os canais dela.</span></div>
          <div class="field"><label>Espera entre perguntas do mesmo membro</label><select class="select" id="userCooldownSeconds">
            ${[0, 10, 20, 30, 60, 120, 300].map((v) => html`<option value="${v}" ${v === s.userCooldownSeconds ? 'selected' : ''}>${v ? `${v} segundos` : 'Sem espera'}</option>`)}</select>
            <span class="help">Evita que uma pessoa gaste o limite do servidor sozinha.</span></div>
        </div>
        <div class="field" style="margin-top:14px"><label>Informações do servidor (base de conhecimento)</label>
          <textarea class="textarea" id="knowledge" rows="10" maxlength="12000" placeholder="Regras, como fazer o set, horários, cargos, links importantes, perguntas frequentes...">${s.knowledge}</textarea>
          <span class="help"><span id="knowledgeCount">0</span>/12000. A IA usa isto para responder. Quanto mais completo, melhores as respostas; ela não inventa o que não estiver aqui.</span></div>
        <div class="field" style="margin-top:14px"><label>Instruções de comportamento</label>
          <textarea class="textarea" id="instructions" rows="3" maxlength="1500" placeholder="Ex.: Fale de forma descontraída, chame os membros de 'parceiro' e sempre indique o canal #suporte para problemas.">${s.instructions}</textarea></div>
      </div></div>

      <div class="card"><div class="card-head"><div><h3>Analisar mensagens</h3><p>A IA lê as mensagens dos membros em lotes e avisa a equipe quando algo parece quebrar as regras (ofensa, ódio, ameaça, spam, golpe, conteúdo sexual, divulgação, dados pessoais).</p></div></div><div class="card-body">
        ${toggleRow('analyzeEnabled', s.analyzeEnabled, 'Ligar análise de mensagens', 'A equipe (admins, moderadores e cargos da equipe) nunca é analisada.')}
        <div class="form-grid" style="margin-top:14px">
          <div class="field"><label>Canal de alertas</label><div id="alertChannel"></div><span class="help">Onde a IA manda os avisos. Use um canal só da equipe.</span></div>
          <div class="field"><label>Cargos avisados em alertas graves</label><div id="alertRoles"></div><span class="help">Mencionados só quando a gravidade for alta.</span></div>
          <div class="field"><label>Canais analisados</label><div id="analyzeChannels"></div><span class="help">Deixe vazio para analisar todos os canais.</span></div>
          <div class="field"><label>Cargos ignorados</label><div id="ignoredRoles"></div><span class="help">Membros com estes cargos não são analisados.</span></div>
        </div>
        <div style="margin-top:14px">${toggleRow('deleteFlagged', s.deleteFlagged, 'Apagar mensagens graves automaticamente', 'Só para gravidade alta. O alerta continua indo para a equipe com o texto da mensagem.')}</div>
        <div class="callout" style="margin-top:14px">A IA pode errar. Use os alertas como aviso e confira antes de punir alguém.</div>
      </div></div>

      <div class="card"><div class="card-head"><div><h3>Equipe e limites</h3><p>Os comandos <code>/ia resumir</code>, <code>/ia responder</code> (sugere resposta em tickets) e <code>/ia analisar</code> são só da equipe.</p></div></div><div class="card-body">
        <div class="form-grid">
          <div class="field"><label>Cargos da equipe</label><div id="staffRoles"></div><span class="help">Além de administradores e moderadores, que já têm acesso.</span></div>
          <div class="field"><label>Limite de usos por dia</label><input class="input" type="number" id="dailyLimit" min="1" max="5000" value="${s.dailyLimit}">
            <span class="help">Conta respostas, comandos e cada lote de análise. Ao chegar no limite, a IA para até o dia seguinte (horário UTC).</span></div>
        </div>
      </div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);

    const pick = {
      answerChannels: mount(body, '#answerChannels', await channelPicker(ctx, s.answerChannels, { multiple: true, kind: 'any' })),
      alertChannel: mount(body, '#alertChannel', await channelPicker(ctx, s.alertChannel)),
      alertRoles: mount(body, '#alertRoles', await rolePicker(ctx, s.alertRoles)),
      analyzeChannels: mount(body, '#analyzeChannels', await channelPicker(ctx, s.analyzeChannels, { multiple: true, kind: 'any' })),
      ignoredRoles: mount(body, '#ignoredRoles', await rolePicker(ctx, s.ignoredRoles)),
      staffRoles: mount(body, '#staffRoles', await rolePicker(ctx, s.staffRoles)),
    };
    const count = () => { $('#knowledgeCount', body).textContent = fmtNumber($('#knowledge', body).value.length); };
    $('#knowledge', body).addEventListener('input', count);
    count();

    $('#save', body).addEventListener('click', (e) => {
      const data = {
        ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue()])),
        ...Object.fromEntries($$('.toggle-row input', body).map((i) => [i.name, i.checked])),
        knowledge: $('#knowledge', body).value,
        instructions: $('#instructions', body).value,
        userCooldownSeconds: Number($('#userCooldownSeconds', body).value),
        dailyLimit: Number($('#dailyLimit', body).value),
      };
      if (data.analyzeEnabled && !data.alertChannel) return notify.warning('Escolha o canal de alertas para ligar a análise.');
      if (!Number.isInteger(data.dailyLimit) || data.dailyLimit < 1) return notify.warning('O limite diário precisa ser um número a partir de 1.');
      return withLoading(e.currentTarget, () => ctx.saveSettings('ai', data), { success: 'Configurações da IA salvas' });
    });
  }

  async function activityView() {
    let kind = '';
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Atividade recente</h3><p>Últimas respostas e alertas da IA neste servidor.</p></div>
      <select class="select" id="kind" style="width:auto"><option value="">Tudo</option><option value="flag">Alertas</option><option value="answer">Respostas</option><option value="test">Testes</option></select></div>
      <div class="card-body" id="list"></div></div>`);
    const list = $('#list', body);
    const link = (e) => (e.channel_id && e.message_id ? `https://discord.com/channels/${ctx.guildId}/${e.channel_id}/${e.message_id}` : null);
    const load = async () => {
      const { rows } = await ctx.api.get(`${ctx.base}/ai/events${qs({ kind })}`);
      if (!rows.length) { list.innerHTML = String(emptyState('Nada por aqui ainda.', 'bot')); return; }
      list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Tipo</th><th>Membro</th><th>Detalhes</th><th>Quando</th><th></th></tr></thead><tbody>
        ${rows.map((e) => {
          const [sevLabel, sevClass] = SEVERITY[e.severity] || [];
          const url = link(e);
          return html`<tr>
            <td class="nowrap">${e.kind === 'flag' ? html`<span class="badge ${sevClass}">${KIND.flag} · ${sevLabel}</span>` : html`<span class="badge">${KIND[e.kind] || e.kind}</span>`}</td>
            <td class="nowrap">${e.user_id ? html`<code>${e.user_id}</code>` : '—'}</td>
            <td style="max-width:460px">${e.kind === 'flag'
              ? html`<strong>${e.categoryLabel || ''}</strong>${e.deleted ? html` <span class="badge danger">apagada</span>` : ''}<div class="muted small">${e.reason || ''}</div><div class="truncate small" style="max-width:440px">“${e.content || ''}”</div>`
              : html`<div class="truncate" style="max-width:440px">${e.summary || ''}</div>`}</td>
            <td class="nowrap" title="${fmtDate(e.created_at)}">${fmtRelative(e.created_at)}</td>
            <td class="actions">${url && !e.deleted ? html`<a class="btn btn-ghost btn-xs" href="${url}" target="_blank" rel="noopener">${ic('external')} Abrir</a>` : ''}</td></tr>`;
        })}</tbody></table></div>`);
    };
    $('#kind', body).addEventListener('change', (e) => { kind = e.target.value; load(); });
    ctx.on('ai:event', () => load());
    await load();
  }

  async function testView() {
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Testar a IA</h3><p>Faça uma pergunta como se fosse um membro e veja a resposta com as configurações salvas. Cada teste conta no limite diário.</p></div></div>
      <div class="card-body"><div class="field"><label>Pergunta</label><textarea class="textarea" id="question" rows="3" maxlength="1500" placeholder="Ex.: Como faço para pegar o cargo de produtor?"></textarea></div>
        <div class="btn-group" style="margin-top:12px"><button class="btn btn-primary" id="ask">${ic('send')} Perguntar</button></div>
        <div id="answer" style="margin-top:16px"></div></div></div>`);
    $('#ask', body).addEventListener('click', async (e) => {
      const question = $('#question', body).value.trim();
      if (question.length < 2) return notify.warning('Escreva uma pergunta.');
      const out = $('#answer', body);
      out.innerHTML = String(html`<div class="muted">A IA está pensando...</div>`);
      const res = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/ai/test`, { question }));
      out.innerHTML = res ? String(html`<div class="answer" style="white-space:pre-wrap">${res.answer}</div>`) : '';
      loadStatus().catch(() => null);
    });
  }

  ctx.on('ai:usage', () => loadStatus().catch(() => null));
  await loadStatus();
  const views = { settings: settingsView, activity: activityView, test: testView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'settings', label: 'Configurar' }, { id: 'activity', label: 'Atividade' }, { id: 'test', label: 'Testar' }], 'settings', show));
  await show('settings');
}
