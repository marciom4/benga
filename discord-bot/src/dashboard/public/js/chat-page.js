// Página /c/CHAVE: abre o chat de atendimento em tela cheia (link para bio do Instagram, WhatsApp, etc.).
(function () {
  var key = location.pathname.split('/').filter(Boolean)[1] || '';
  var s = document.createElement('script');
  s.src = '/chat.js';
  s.setAttribute('data-bot', key);
  s.setAttribute('data-mode', 'page');
  document.body.appendChild(s);
}());
