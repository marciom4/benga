/*
 * Chat de atendimento para colar em qualquer site:
 *   <script src="https://SEU-SITE/chat.js" data-bot="CHAVE" async></script>
 * Com data-mode="page" ocupa a página inteira (usado em /c/CHAVE).
 */
(function () {
  'use strict';
  var script = document.currentScript || document.querySelector('script[data-bot]');
  if (!script || window.__drnChat) return;
  window.__drnChat = true;
  var KEY = script.getAttribute('data-bot');
  var PAGE = script.getAttribute('data-mode') === 'page';
  var ORIGIN = new URL(script.src, location.href).origin;
  var API = ORIGIN + '/api/chat/' + encodeURIComponent(KEY);
  var STORE = 'drn-chat:' + KEY;
  var state = { visitor: null, last: 0, open: PAGE, sending: false, timer: null, cfg: null, seen: {} };
  try { state.visitor = localStorage.getItem(STORE); } catch (e) { /* sem armazenamento */ }

  var host = document.createElement('div');
  host.style.cssText = PAGE ? 'position:fixed;inset:0;z-index:2147483000' : 'position:fixed;right:18px;bottom:18px;z-index:2147483000';
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  root.innerHTML = '<style>' +
    ':host{all:initial}*{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.fab{width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;background:var(--c);color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.25);display:grid;place-items:center;transition:transform .2s}' +
    '.fab:hover{transform:scale(1.06)}.fab svg{width:28px;height:28px}' +
    '.dot{position:absolute;top:2px;right:2px;width:14px;height:14px;border-radius:50%;background:#ef4444;border:2px solid #fff;display:none}' +
    '.box{position:absolute;right:0;bottom:76px;width:370px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 110px);background:#fff;border-radius:18px;box-shadow:0 20px 60px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden;color:#111}' +
    '.wrap.page{position:absolute;inset:0}.page .box{position:static;width:100%;max-width:none;height:100%;max-height:none;border-radius:0;display:flex}' +
    '.open .box{display:flex;animation:up .22s ease}@keyframes up{from{opacity:0;transform:translateY(12px)}}' +
    '.head{background:var(--c);color:#fff;padding:14px 16px;display:flex;align-items:center;gap:12px}' +
    '.av{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.25) center/cover;flex:none;display:grid;place-items:center;font-weight:700}' +
    '.t{flex:1;min-width:0}.t b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.t span{font-size:12px;opacity:.9}' +
    '.x{background:none;border:0;color:#fff;font-size:26px;cursor:pointer;line-height:1;padding:0 4px}.page .x{display:none}' +
    '.msgs{flex:1;overflow-y:auto;padding:16px;background:#f4f6f8;display:flex;flex-direction:column;gap:8px}' +
    '.m{max-width:82%;padding:9px 13px;border-radius:16px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}' +
    '.m.bot,.m.agent{background:#fff;border-bottom-left-radius:4px;align-self:flex-start;box-shadow:0 1px 2px rgba(0,0,0,.06)}' +
    '.m.me{background:var(--c);color:#fff;border-bottom-right-radius:4px;align-self:flex-end}' +
    '.m.agent::before{content:attr(data-who);display:block;font-size:11px;font-weight:700;color:var(--c);margin-bottom:2px}' +
    '.m a{color:inherit;font-weight:600}' +
    '.btns{display:flex;flex-wrap:wrap;gap:6px;align-self:flex-start;max-width:92%}' +
    '.btns button{border:1.5px solid var(--c);color:var(--c);background:#fff;border-radius:999px;padding:7px 13px;font-size:13px;font-weight:600;cursor:pointer}' +
    '.btns button:hover{background:var(--c);color:#fff}' +
    '.typing{align-self:flex-start;background:#fff;border-radius:16px;padding:10px 14px;display:none}.typing i{display:inline-block;width:7px;height:7px;margin:0 2px;border-radius:50%;background:#9aa3ad;animation:b 1s infinite}' +
    '.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}@keyframes b{50%{transform:translateY(-4px);opacity:.5}}' +
    '.foot{display:flex;gap:8px;padding:10px;border-top:1px solid #e5e7eb;background:#fff}' +
    '.foot textarea{flex:1;resize:none;border:1px solid #d1d5db;border-radius:12px;padding:10px 12px;font-size:14px;max-height:100px;outline:none;color:#111;background:#fff}' +
    '.foot textarea:focus{border-color:var(--c)}' +
    '.send{width:44px;border:0;border-radius:12px;background:var(--c);color:#fff;cursor:pointer;display:grid;place-items:center}.send:disabled{opacity:.5}' +
    '.note{font-size:11px;color:#6b7280;text-align:center;padding:0 0 8px;background:#fff}' +
    '.err{font-size:12px;color:#b91c1c;text-align:center;padding:6px}' +
    '</style>' +
    '<div class="wrap' + (PAGE ? ' page open' : '') + '">' +
    '<div class="box" role="dialog" aria-label="Chat de atendimento">' +
    '<div class="head"><div class="av"></div><div class="t"><b class="title">Atendimento</b><span class="status">Online</span></div><button class="x" aria-label="Fechar">×</button></div>' +
    '<div class="msgs" aria-live="polite"></div>' +
    '<div class="foot"><textarea rows="1" maxlength="1000" placeholder="Escreva sua mensagem..."></textarea><button class="send" aria-label="Enviar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg></button></div>' +
    '<div class="note">Atendimento automático · pode chamar uma pessoa a qualquer momento</div>' +
    '</div>' +
    (PAGE ? '' : '<button class="fab" aria-label="Abrir chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.9-.9L3 21l2-5a8.4 8.4 0 0 1-.9-3.9A8.5 8.5 0 0 1 12.5 3a8.4 8.4 0 0 1 8.5 8.5z"/></svg><span class="dot"></span></button>') +
    '</div>';

  var $ = function (s) { return root.querySelector(s); };
  var wrap = $('.wrap'), msgs = $('.msgs'), input = $('textarea'), sendBtn = $('.send');
  var typing = document.createElement('div');
  typing.className = 'typing';
  typing.innerHTML = '<i></i><i></i><i></i>';

  function api(path, body) {
    return fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Erro'); return d; }); });
  }

  function linkify(el, text) {
    String(text).split(/(https?:\/\/[^\s]+)/g).forEach(function (part, i) {
      if (i % 2) { var a = document.createElement('a'); a.href = part; a.target = '_blank'; a.rel = 'noopener nofollow'; a.textContent = part; el.appendChild(a); }
      else el.appendChild(document.createTextNode(part));
    });
  }

  function clearButtons() { root.querySelectorAll('.btns').forEach(function (b) { b.remove(); }); }

  function add(m) {
    if (m.id && state.seen[m.id]) return null;
    if (m.id) { state.seen[m.id] = 1; state.last = Math.max(state.last, m.id); }
    var el = document.createElement('div');
    el.className = 'm ' + (m.from === 'me' ? 'me' : m.from === 'agent' ? 'agent' : 'bot');
    if (m.from === 'agent') el.setAttribute('data-who', 'Atendente');
    linkify(el, m.text);
    if (m.link && m.link.url) { el.appendChild(document.createTextNode('\n')); var a = document.createElement('a'); a.href = m.link.url; a.target = '_blank'; a.rel = 'noopener nofollow'; a.textContent = m.link.label + ' →'; el.appendChild(a); }
    msgs.insertBefore(el, typing.parentNode ? typing : null);
    if (m.buttons && m.buttons.length && m.from !== 'me') showButtons(m.buttons);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  function showButtons(list) {
    clearButtons();
    var box = document.createElement('div');
    box.className = 'btns';
    list.forEach(function (label, i) {
      var b = document.createElement('button');
      b.textContent = label;
      b.onclick = function () { send({ choice: i }, label); };
      box.appendChild(b);
    });
    msgs.appendChild(box);
  }

  function setTyping(on) {
    if (on) msgs.appendChild(typing);
    typing.style.display = on ? 'block' : 'none';
    msgs.scrollTop = msgs.scrollHeight;
  }

  function error(text) {
    var e = document.createElement('div'); e.className = 'err'; e.textContent = text; msgs.appendChild(e);
    setTimeout(function () { e.remove(); }, 5000);
  }

  function send(body, label) {
    if (state.sending) return;
    var text = body.text !== undefined ? body.text : label;
    if (!text || !String(text).trim()) return;
    state.sending = true; sendBtn.disabled = true; clearButtons();
    var tempEl = add({ from: 'me', text: text });
    setTyping(true);
    body.visitorId = state.visitor;
    api('/message', body).then(function (d) {
      if (tempEl) tempEl.remove();
      setTyping(false);
      d.messages.forEach(add);
      setStatus(d.human);
    }).catch(function (e) { setTyping(false); error(e.message); })
      .then(function () { state.sending = false; sendBtn.disabled = false; });
  }

  function setStatus(human) {
    $('.status').textContent = human ? 'Falando com a equipe' : (state.cfg && !state.cfg.online ? 'Fora do horário' : 'Online');
  }

  function poll() {
    clearTimeout(state.timer);
    if (!state.open || document.hidden) { state.timer = setTimeout(poll, 4000); return; }
    api('/poll?visitor=' + encodeURIComponent(state.visitor) + '&after=' + state.last).then(function (d) {
      d.messages.forEach(add); setStatus(d.human);
      if (d.messages.length && !state.open) $('.dot') && ($('.dot').style.display = 'block');
    }).catch(function () { /* tenta de novo */ }).then(function () { state.timer = setTimeout(poll, 4000); });
  }

  function start() {
    api('/session?visitor=' + encodeURIComponent(state.visitor || '')).then(function (d) {
      state.visitor = d.visitorId; state.cfg = d.config;
      try { localStorage.setItem(STORE, d.visitorId); } catch (e) { /* sem armazenamento */ }
      host.style.setProperty('--c', d.config.color);
      wrap.style.setProperty('--c', d.config.color);
      $('.title').textContent = d.config.title || d.config.businessName;
      var av = $('.av');
      if (d.config.avatar) av.style.backgroundImage = 'url("' + d.config.avatar.replace(/"/g, '') + '")';
      else av.textContent = (d.config.businessName || '?').charAt(0).toUpperCase();
      if (!d.messages.length) add({ from: 'bot', text: d.config.greeting, buttons: d.config.buttons });
      else d.messages.forEach(add);
      setStatus(d.human);
      if (PAGE) document.title = d.config.title || d.config.businessName;
      poll();
    }).catch(function (e) {
      if (PAGE) { msgs.textContent = e.message; return; }
      host.remove(); // chat desligado: não mostra nada no site
    });
  }

  function toggle(open) {
    state.open = open;
    wrap.classList.toggle('open', open);
    if (open) { if ($('.dot')) $('.dot').style.display = 'none'; setTimeout(function () { input.focus(); }, 50); msgs.scrollTop = msgs.scrollHeight; }
  }
  if ($('.fab')) $('.fab').onclick = function () { toggle(!state.open); };
  $('.x').onclick = function () { toggle(false); };
  sendBtn.onclick = function () { var t = input.value; input.value = ''; send({ text: t }); };
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendBtn.onclick(); } });

  (document.body || document.documentElement).appendChild(host);
  start();
})();
