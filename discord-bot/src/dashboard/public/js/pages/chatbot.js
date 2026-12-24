import { html, ic, $, $$, emptyState, withLoading, notify, copyText, fmtRelative, toggleRow } from '../ui.js';
import { pageHead, tabs } from '../components/common.js';

const CH_LABEL = { site: 'Site', whatsapp: 'WhatsApp', instagram: 'Instagram' };
const STATUS = { bot: ['Com o bot', ''], human: ['Esperando atendente', 'warning'], closed: ['Encerrada', ''] };
const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export async function render(root, ctx) {
  const id = Number(window.location.pathname.split('/')[3]);
  let bot = await ctx.api.get(`/chatbots/${id}`);
  let cfg = structuredClone(bot.config);
  let tab = 'inbox';
  ctx.setTitle(bot.name, 'Bot de atendimento');

  root.innerHTML = String(html`${pageHead(bot.name, 'Configure como o bot responde e atenda as conversas que pediram uma pessoa.',
    html`<a class="btn btn-ghost" href="/dashboard/chatbots" data-link>← Voltar</a><a class="btn btn-ghost" href="${bot.chat_url}" target="_blank" rel="noopener">${ic('external')} Testar o chat</a>`)}
    ${bot.live ? '' : html`<div class="callout warning" style="margin-bottom:16px">${ic('zap')} Este bot está desligado${bot.enabled ? ' porque o plano do cliente venceu' : ''}. Ele não responde ninguém.</div>`}
    <div id="tabs"></div><div id="body" style="margin-top:16px"></div>`);
  $('#tabs', root).replaceWith(tabs([
    { id: 'inbox', label: `Conversas${bot.stats.waiting ? ` (${bot.stats.waiting})` : ''}` },
    { id: 'answers', label: 'Respostas' }, { id: 'ai', label: 'IA' }, { id: 'look', label: 'Aparência e horário' }, { id: 'channels', label: 'Canais' },
  ], tab, (t) => { tab = t; show(); }));
  const body = $('#body', root);

  async function saveConfig(btn) {
    await withLoading(btn, async () => {
      bot = await ctx.api.put(`/chatbots/${id}/config`, cfg);
      cfg = structuredClone(bot.config);
    }, { success: 'Salvo! Já vale no chat.' });
  }
  const saveBar = () => html`<div class="save-bar"><button class="btn btn-primary" data-save>${ic('save')} Salvar</button></div>`;
  const bindSave = () => $('[data-save]', body)?.addEventListener('click', (e) => saveConfig(e.currentTarget));
  const bindInputs = (map) => {
    for (const [sel, set] of Object.entries(map)) {
      const node = $(sel, body);
      if (node) node.addEventListener(node.type === 'checkbox' ? 'change' : 'input', () => set(node.type === 'checkbox' ? node.checked : node.value, node));
    }
  };

  // ───────────── Conversas ─────────────
  let filter = '';
  let openId = null;
  let lastMsg = 0;
  let timer = null;
  ctx.onCleanup(() => clearInterval(timer));

  async function inbox() {
    body.innerHTML = String(html`<div class="inbox">
      <div class="inbox-list card"><div class="fchips" style="padding:12px">${[['', 'Todas'], ['human', 'Esperando'], ['bot', 'Com o bot'], ['closed', 'Encerradas']].map(([v, l]) => html`<button class="fchip ${filter === v ? 'active' : ''}" data-f="${v}">${l}</button>`)}</div><div id="convs"></div></div>
      <div class="inbox-chat card" id="chat">${emptyState('Escolha uma conversa à esquerda.', 'message')}</div></div>`);
    $$('[data-f]', body).forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; inbox(); }));
    await loadConvs();
    if (openId) openConv(openId);
    clearInterval(timer);
    timer = setInterval(() => { if (tab === 'inbox' && !document.hidden) { loadConvs(); if (openId) refreshConv(); } }, 5000);
  }

  async function loadConvs() {
    const { rows } = await ctx.api.get(`/chatbots/${id}/conversations${filter ? `?status=${filter}` : ''}`);
    const box = $('#convs', body);
    if (!box) return;
    box.innerHTML = String(rows.length ? html`${rows.map((c) => html`<button class="conv ${c.id === openId ? 'active' : ''}" data-c="${c.id}">
      <div class="conv-top"><strong class="truncate">${c.name || (c.channel === 'site' ? 'Visitante do site' : c.visitor_id)}</strong><span class="subtle small nowrap">${fmtRelative(c.last_at)}</span></div>
      <div class="conv-bottom"><span class="small muted truncate">${c.last_text || ''}</span>${c.unread ? html`<span class="unread">${c.unread}</span>` : ''}</div>
      <div class="conv-tags"><span class="badge">${CH_LABEL[c.channel]}</span>${c.status === 'human' ? html`<span class="badge warning">Esperando atendente</span>` : ''}</div></button>`)}`
      : html`<div style="padding:16px">${emptyState('Nenhuma conversa ainda.', 'inbox')}</div>`);
    $$('[data-c]', box).forEach((b) => b.addEventListener('click', () => openConv(Number(b.dataset.c))));
  }

  const bubble = (m) => html`<div class="bub ${m.sender}"><div class="bub-text">${m.text}</div>
    ${m.meta?.buttons?.length ? html`<div class="bub-btns">${m.meta.buttons.map((b) => html`<span>${b}</span>`)}</div>` : ''}
    <div class="bub-meta">${m.sender === 'visitor' ? 'Cliente' : m.sender === 'agent' ? (m.meta?.who || 'Equipe') : 'Bot'} · ${fmtRelative(m.created_at)}</div></div>`;

  async function openConv(cid) {
    openId = cid;
    const d = await ctx.api.get(`/chatbots/${id}/conversations/${cid}`);
    const c = d.conversation;
    lastMsg = d.messages.at(-1)?.id || 0;
    const chat = $('#chat', body);
    chat.innerHTML = String(html`<div class="chat-head"><div><strong>${c.name || (c.channel === 'site' ? 'Visitante do site' : c.visitor_id)}</strong>
        <div class="subtle small">${CH_LABEL[c.channel]} · <span class="badge ${STATUS[c.status][1]}">${STATUS[c.status][0]}</span></div></div>
        <div class="btn-group">${c.status !== 'bot' ? html`<button class="btn btn-ghost btn-sm" data-st="bot" title="O bot volta a responder">${ic('bot')} Devolver ao bot</button>` : html`<button class="btn btn-ghost btn-sm" data-st="human" title="O bot para de responder">${ic('headset')} Assumir</button>`}
        ${c.status !== 'closed' ? html`<button class="btn btn-ghost btn-sm" data-st="closed">${ic('check')} Encerrar</button>` : ''}</div></div>
      <div class="chat-msgs" id="msgs">${d.messages.map(bubble)}</div>
      <div class="chat-reply"><textarea class="textarea" id="reply" rows="2" maxlength="1000" placeholder="Escreva a resposta... (Enter envia)"></textarea><button class="btn btn-primary" id="send">${ic('send')}</button></div>
      ${c.channel === 'whatsapp' ? html`<p class="help" style="padding:0 14px 10px">No WhatsApp, só dá para responder até 24 horas depois da última mensagem do cliente (regra da Meta).</p>` : ''}`);
    const msgs = $('#msgs', chat); msgs.scrollTop = msgs.scrollHeight;
    $$('[data-st]', chat).forEach((b) => b.addEventListener('click', () => withLoading(b, async () => { await ctx.api.post(`/chatbots/${id}/conversations/${cid}/status`, { status: b.dataset.st }); await openConv(cid); await loadConvs(); })));
    const send = async () => {
      const t = $('#reply', chat).value.trim();
      if (!t) return;
      await withLoading($('#send', chat), async () => { await ctx.api.post(`/chatbots/${id}/conversations/${cid}/reply`, { text: t }); $('#reply', chat).value = ''; await openConv(cid); });
    };
    $('#send', chat).addEventListener('click', send);
    $('#reply', chat).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    loadConvs();
  }

  async function refreshConv() {
    const d = await ctx.api.get(`/chatbots/${id}/conversations/${openId}`).catch(() => null);
    const msgs = $('#msgs', body);
    if (!d || !msgs) return;
    const fresh = d.messages.filter((m) => m.id > lastMsg);
    if (!fresh.length) return;
    lastMsg = fresh.at(-1).id;
    msgs.insertAdjacentHTML('beforeend', String(html`${fresh.map(bubble)}`));
    msgs.scrollTop = msgs.scrollHeight;
  }

  // ───────────── Respostas ─────────────
  function answers() {
    const row = (m, i) => html`<div class="menu-row" data-i="${i}">
      <div class="grid grid-2" style="gap:10px"><div class="field"><label>Texto do botão</label><input class="input" data-k="label" maxlength="40" value="${m.label}"></div>
      <div class="field"><label>O que acontece</label><select class="select" data-k="type">
        <option value="answer" ${m.type === 'answer' ? 'selected' : ''}>Responde um texto</option>
        <option value="human" ${m.type === 'human' ? 'selected' : ''}>Chama um atendente</option>
        <option value="link" ${m.type === 'link' ? 'selected' : ''}>Manda um link</option></select></div></div>
      ${m.type !== 'human' ? html`<div class="field"><label>${m.type === 'link' ? 'Texto antes do link (opcional)' : 'Resposta'}</label><textarea class="textarea" data-k="answer" rows="2" maxlength="1000">${m.answer}</textarea></div>` : ''}
      ${m.type === 'link' ? html`<div class="field"><label>Link</label><input class="input" data-k="url" placeholder="https://..." value="${m.url}"></div>` : ''}
      <div class="btn-group"><button class="btn btn-ghost btn-sm" data-up ${i ? '' : 'disabled'}>↑</button><button class="btn btn-ghost btn-sm" data-down ${i < cfg.menu.length - 1 ? '' : 'disabled'}>↓</button><button class="btn btn-ghost btn-sm" data-rm>${ic('trash')} Tirar</button></div></div>`;
    const kw = (k, i) => html`<div class="menu-row" data-j="${i}"><div class="field"><label>Palavras (separe com vírgula)</label><input class="input" data-k="words" maxlength="300" placeholder="pix, cartão, pagamento" value="${k.words}"></div>
      <div class="field"><label>Resposta</label><textarea class="textarea" data-k="answer" rows="2" maxlength="1000">${k.answer}</textarea></div>
      <button class="btn btn-ghost btn-sm" data-rmk>${ic('trash')} Tirar</button></div>`;
    body.innerHTML = String(html`<div class="grid grid-2">
      <div class="card"><div class="card-head"><div><h3>Mensagem de boas-vindas</h3><p class="muted small">A primeira coisa que o cliente vê, com os botões embaixo.</p></div></div><div class="card-body">
        <textarea class="textarea" id="greet" rows="3" maxlength="500">${cfg.greeting}</textarea></div></div>
      <div class="card"><div class="card-head"><div><h3>Quando não entender</h3><p class="muted small">Usada quando nem os botões, nem as palavras, nem a IA resolvem.</p></div></div><div class="card-body">
        <textarea class="textarea" id="fallback" rows="3" maxlength="500">${cfg.fallback}</textarea>
        <div class="field" style="margin-top:10px"><label>Ao chamar um atendente</label><textarea class="textarea" id="handoff" rows="2" maxlength="500">${cfg.handoffMessage}</textarea></div></div></div></div>
      <div class="card" style="margin-top:16px"><div class="card-head"><div><h3>Botões do menu</h3><p class="muted small">Até 10. No WhatsApp e no Instagram viram uma lista numerada.</p></div>
        <button class="btn btn-ghost btn-sm" id="addm" ${cfg.menu.length >= 10 ? 'disabled' : ''}>${ic('plus')} Botão</button></div><div class="card-body" id="menu">${cfg.menu.map(row)}</div></div>
      <div class="card" style="margin-top:16px"><div class="card-head"><div><h3>Respostas por palavra-chave</h3><p class="muted small">Se a mensagem tiver uma dessas palavras, o bot responde na hora (sem gastar IA).</p></div>
        <button class="btn btn-ghost btn-sm" id="addk">${ic('plus')} Palavra-chave</button></div><div class="card-body" id="kws">${cfg.keywords.length ? cfg.keywords.map(kw) : html`<p class="muted small">Nenhuma ainda.</p>`}</div></div>
      ${saveBar()}`);
    bindInputs({ '#greet': (v) => { cfg.greeting = v; }, '#fallback': (v) => { cfg.fallback = v; }, '#handoff': (v) => { cfg.handoffMessage = v; } });
    $$('#menu [data-i]', body).forEach((r) => {
      const i = Number(r.dataset.i);
      $$('[data-k]', r).forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => { cfg.menu[i][inp.dataset.k] = inp.value; if (inp.tagName === 'SELECT') answers(); }));
      $('[data-rm]', r).addEventListener('click', () => { cfg.menu.splice(i, 1); answers(); });
      $('[data-up]', r).addEventListener('click', () => { [cfg.menu[i - 1], cfg.menu[i]] = [cfg.menu[i], cfg.menu[i - 1]]; answers(); });
      $('[data-down]', r).addEventListener('click', () => { [cfg.menu[i + 1], cfg.menu[i]] = [cfg.menu[i], cfg.menu[i + 1]]; answers(); });
    });
    $$('#kws [data-j]', body).forEach((r) => {
      const j = Number(r.dataset.j);
      $$('[data-k]', r).forEach((inp) => inp.addEventListener('input', () => { cfg.keywords[j][inp.dataset.k] = inp.value; }));
      $('[data-rmk]', r).addEventListener('click', () => { cfg.keywords.splice(j, 1); answers(); });
    });
    $('#addm', body).addEventListener('click', () => { cfg.menu.push({ label: 'Novo botão', type: 'answer', answer: '', url: '' }); answers(); });
    $('#addk', body).addEventListener('click', () => { cfg.keywords.push({ words: '', answer: '' }); answers(); });
    bindSave();
  }

  // ───────────── IA ─────────────
  function ai() {
    body.innerHTML = String(html`${bot.ai_ready ? '' : html`<div class="callout warning" style="margin-bottom:16px">${ic('zap')} A IA ainda não tem chave configurada no bot (ANTHROPIC_API_KEY). Enquanto isso, o bot usa só os botões e as palavras-chave.</div>`}
      <div class="card"><div class="card-body">
        ${toggleRow('ai-on', cfg.ai.enabled, 'Responder com IA', 'Quando a pergunta não bate com um botão nem com uma palavra-chave, a IA responde usando as informações abaixo. Se não souber, chama um atendente.')}
        <div class="field" style="margin-top:14px"><label>Informações do negócio</label>
          <textarea class="textarea" id="info" rows="12" maxlength="8000" placeholder="Ex.: Somos o Açaí do Zé, na Rua X, 123. Açaí 300ml R$ 12, 500ml R$ 18, 700ml R$ 24. Adicionais R$ 2 cada. Entregamos no bairro Centro e Vila Nova (taxa R$ 5). Aceitamos Pix e cartão. Pedidos pelo WhatsApp (11) 99999-9999.">${cfg.ai.info}</textarea>
          <p class="help">Quanto mais completo, melhor ela responde. A IA nunca inventa preços: o que não estiver aqui ela passa para um atendente. <span id="count"></span></p></div>
        <div class="grid grid-2"><div class="field"><label>Jeito de falar</label><select class="select" id="tone">
          <option value="amigavel" ${cfg.ai.tone === 'amigavel' ? 'selected' : ''}>Simpático</option>
          <option value="formal" ${cfg.ai.tone === 'formal' ? 'selected' : ''}>Formal</option>
          <option value="divertido" ${cfg.ai.tone === 'divertido' ? 'selected' : ''}>Descontraído</option></select></div>
        <div class="field"><label>Máximo de respostas da IA por dia</label><input class="input" type="number" id="limit" min="10" max="5000" value="${cfg.ai.dailyLimit}"><p class="help">Controla o gasto. Depois do limite, o bot usa só botões e palavras-chave.</p></div></div>
      </div></div>${saveBar()}`);
    const count = () => { $('#count', body).textContent = `(${$('#info', body).value.length}/8000)`; };
    count();
    bindInputs({ '[name="ai-on"]': (v) => { cfg.ai.enabled = v; }, '#info': (v) => { cfg.ai.info = v; count(); }, '#tone': (v) => { cfg.ai.tone = v; }, '#limit': (v) => { cfg.ai.dailyLimit = Number(v) || 200; } });
    bindSave();
  }

  // ───────────── Aparência e horário ─────────────
  function look() {
    body.innerHTML = String(html`<div class="grid grid-2">
      <div class="card"><div class="card-head"><div><h3>Aparência do chat</h3></div></div><div class="card-body">
        <div class="field"><label>Título no topo do chat</label><input class="input" id="title" maxlength="60" value="${cfg.title}"></div>
        <div class="field"><label>Nome do negócio (a IA usa)</label><input class="input" id="biz" maxlength="80" value="${cfg.businessName}"></div>
        <div class="field"><label>Cor</label><input class="input" type="color" id="color" value="${cfg.color}" style="height:44px;padding:4px"></div>
        <div class="field"><label>Foto (link de uma imagem, opcional)</label><input class="input" id="avatar" placeholder="https://..." value="${cfg.avatar}"></div>
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Horário de atendimento</h3><p class="muted small">Fora do horário, quem pedir um atendente recebe a mensagem abaixo. O bot continua respondendo.</p></div></div><div class="card-body">
        ${toggleRow('h-on', cfg.hours.enabled, 'Usar horário de atendimento', 'Horário de Brasília.')}
        <div class="grid grid-2" style="margin-top:12px"><div class="field"><label>Abre</label><input class="input" type="time" id="open" value="${cfg.hours.open}"></div><div class="field"><label>Fecha</label><input class="input" type="time" id="close" value="${cfg.hours.close}"></div></div>
        <div class="fchips" style="margin-bottom:12px">${DAYS.map((d, i) => html`<button class="fchip ${cfg.hours.days.includes(i) ? 'active' : ''}" data-day="${i}">${d}</button>`)}</div>
        <div class="field"><label>Mensagem fora do horário</label><textarea class="textarea" id="off" rows="3" maxlength="500">${cfg.hours.message}</textarea></div>
      </div></div></div>${saveBar()}`);
    bindInputs({
      '#title': (v) => { cfg.title = v; }, '#biz': (v) => { cfg.businessName = v; }, '#color': (v) => { cfg.color = v; }, '#avatar': (v) => { cfg.avatar = v.trim(); },
      '[name="h-on"]': (v) => { cfg.hours.enabled = v; }, '#open': (v) => { cfg.hours.open = v; }, '#close': (v) => { cfg.hours.close = v; }, '#off': (v) => { cfg.hours.message = v; },
    });
    $$('[data-day]', body).forEach((b) => b.addEventListener('click', () => {
      const d = Number(b.dataset.day);
      cfg.hours.days = cfg.hours.days.includes(d) ? cfg.hours.days.filter((x) => x !== d) : [...cfg.hours.days, d].sort();
      b.classList.toggle('active');
    }));
    bindSave();
  }

  // ───────────── Canais ─────────────
  function channels() {
    const secret = (name, label, has, help) => html`<div class="field"><label>${label} ${has ? html`<span class="badge success">salvo</span>` : ''}</label>
      <input class="input" type="password" autocomplete="off" data-secret="${name}" placeholder="${has ? 'Deixe vazio para manter o atual' : 'Cole aqui'}"><p class="help">${help}</p></div>`;
    body.innerHTML = String(html`
      <div class="card"><div class="card-head"><div><h3>${ic('globe')} Chat no site</h3><p class="muted small">Funciona na hora, sem aprovação de ninguém.</p></div>${''}</div><div class="card-body">
        ${toggleRow('ch-site', cfg.channels.site, 'Ligado no site', 'Uma bolinha de chat aparece no canto do site.')}
        <div class="field" style="margin-top:14px"><label>Código para colar no site (antes do &lt;/body&gt;)</label>
          <div class="copy-row"><code class="mono" id="embed">${bot.embed}</code><button class="btn btn-ghost btn-sm" data-copy="embed">${ic('copy')} Copiar</button></div>
          <p class="help">Funciona em qualquer site: WordPress, Wix (Código personalizado), Nuvemshop, Shopify, site feito à mão.</p></div>
        <div class="field"><label>Sem site? Link do chat em tela cheia</label>
          <div class="copy-row"><code class="mono" id="link">${bot.chat_url}</code><button class="btn btn-ghost btn-sm" data-copy="link">${ic('copy')} Copiar</button></div>
          <p class="help">Coloque na bio do Instagram, no status do WhatsApp ou num QR Code.</p></div>
      </div></div>

      <div class="card" style="margin-top:16px"><div class="card-head"><div><h3>${ic('message')} WhatsApp (API oficial)</h3><p class="muted small">Precisa de uma conta Meta Business e de um número só para o bot. A Meta cobra por conversa iniciada pela empresa.</p></div></div><div class="card-body">
        ${toggleRow('ch-wa', cfg.channels.whatsapp, 'Ligado no WhatsApp', '')}
        <details class="howto"><summary>Passo a passo para ligar</summary><ol class="steps-list">
          <li>Entre em developers.facebook.com, crie um app do tipo <strong>Empresa</strong> e adicione o produto <strong>WhatsApp</strong>.</li>
          <li>Em WhatsApp → Configuração da API, cadastre o número do bot e copie o <strong>ID do número de telefone</strong>.</li>
          <li>Crie um <strong>token permanente</strong> (Configurações do negócio → Usuários do sistema → Gerar token, com a permissão whatsapp_business_messaging).</li>
          <li>Em Configurações do app → Básico, copie a <strong>Chave secreta do app</strong>.</li>
          <li>Em WhatsApp → Configuração → Webhook, cole a URL e o token de verificação abaixo e assine o campo <strong>messages</strong>.</li></ol></details>
        <div class="grid grid-2"><div class="field"><label>ID do número de telefone</label><input class="input" id="wa-id" value="${cfg.whatsapp.phoneNumberId}" placeholder="Ex.: 123456789012345"></div>
          ${secret('whatsappToken', 'Token permanente', bot.has.whatsappToken, 'Fica guardado com criptografia e nunca aparece de novo.')}</div>
      </div></div>

      <div class="card" style="margin-top:16px"><div class="card-head"><div><h3>${ic('heart')} Instagram (API oficial)</h3><p class="muted small">Precisa de conta profissional (Empresa ou Criador). Para atender contas de outras pessoas, o app precisa passar pela análise da Meta.</p></div></div><div class="card-body">
        ${toggleRow('ch-ig', cfg.channels.instagram, 'Ligado no Instagram (Direct)', '')}
        <details class="howto"><summary>Passo a passo para ligar</summary><ol class="steps-list">
          <li>No mesmo app da Meta, adicione o produto <strong>Instagram</strong> (API com login do Instagram).</li>
          <li>Conecte a conta profissional e gere o <strong>token de acesso</strong> com a permissão instagram_business_manage_messages.</li>
          <li>Copie o <strong>ID da conta do Instagram</strong>.</li>
          <li>Em Webhooks do Instagram, cole a URL e o token de verificação abaixo e assine o campo <strong>messages</strong>.</li></ol></details>
        <div class="grid grid-2"><div class="field"><label>ID da conta do Instagram</label><input class="input" id="ig-id" value="${cfg.instagram.accountId}" placeholder="Ex.: 17841400000000000"></div>
          ${secret('instagramToken', 'Token de acesso', bot.has.instagramToken, 'Fica guardado com criptografia e nunca aparece de novo.')}</div>
      </div></div>

      <div class="card" style="margin-top:16px"><div class="card-head"><div><h3>${ic('key')} Webhook da Meta (WhatsApp e Instagram)</h3></div></div><div class="card-body">
        <div class="field"><label>URL de retorno (callback)</label><div class="copy-row"><code class="mono" id="hook">${bot.webhook_url}</code><button class="btn btn-ghost btn-sm" data-copy="hook">${ic('copy')} Copiar</button></div></div>
        <div class="field"><label>Token de verificação</label><div class="copy-row"><code class="mono" id="vt">${bot.verify_token}</code><button class="btn btn-ghost btn-sm" data-copy="vt">${ic('copy')} Copiar</button></div></div>
        ${secret('appSecret', 'Chave secreta do app da Meta', bot.has.appSecret, 'Obrigatória: confirma que as mensagens vêm mesmo da Meta.')}
        <button class="btn btn-ghost" id="save-secrets">${ic('lock')} Salvar tokens</button>
      </div></div>
      ${saveBar()}`);
    $$('[data-copy]', body).forEach((b) => b.addEventListener('click', () => copyText($(`#${b.dataset.copy}`, body).textContent)));
    bindInputs({
      '[name="ch-site"]': (v) => { cfg.channels.site = v; }, '[name="ch-wa"]': (v) => { cfg.channels.whatsapp = v; }, '[name="ch-ig"]': (v) => { cfg.channels.instagram = v; },
      '#wa-id': (v) => { cfg.whatsapp.phoneNumberId = v.trim(); }, '#ig-id': (v) => { cfg.instagram.accountId = v.trim(); },
    });
    $('#save-secrets', body).addEventListener('click', (e) => withLoading(e.currentTarget, async () => {
      const data = {};
      $$('[data-secret]', body).forEach((inp) => { if (inp.value.trim()) data[inp.dataset.secret] = inp.value.trim(); });
      if (!Object.keys(data).length) throw new Error('Cole pelo menos um token.');
      bot = await ctx.api.put(`/chatbots/${id}/secrets`, data);
      channels();
    }, { success: 'Tokens salvos com segurança' }));
    bindSave();
  }

  function show() {
    clearInterval(timer);
    ({ inbox, answers, ai, look, channels })[tab]();
  }
  show();
}
