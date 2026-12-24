// DRN Assistente: liga o chat de demonstração e o link de compra escolhidos no painel.
const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

fetch('/api/public/assistant').then((r) => r.json()).then(({ demoKey, buyUrl }) => {
  if (buyUrl) document.querySelectorAll('[data-buy]').forEach((a) => { a.href = buyUrl; a.target = '_blank'; a.rel = 'noopener'; });
  if (demoKey) {
    const s = document.createElement('script');
    s.src = '/chat.js';
    s.async = true;
    s.dataset.bot = demoKey;
    document.body.appendChild(s);
  } else {
    const t = document.getElementById('demo-text');
    if (t) t.textContent = 'Veja no celular ao lado como o assistente conversa. Quer testar com o seu negócio? Fale com a gente e montamos uma demonstração.';
  }
}).catch(() => null);
