const form = document.getElementById('form');
const error = document.getElementById('error');
const submit = document.getElementById('submit');
const password = document.getElementById('password');

document.getElementById('toggle').addEventListener('click', (e) => {
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  e.currentTarget.textContent = show ? 'Esconder' : 'Mostrar';
});

const isOwnerPage = window.location.pathname === '/dono';
const pageName = isOwnerPage ? 'Painel do dono' : 'Área do cliente';
if (isOwnerPage) {
  document.getElementById('title').textContent = pageName;
  document.getElementById('subtitle').textContent = 'Entre com o usuário e a senha do dono do bot.';
  document.getElementById('foot').innerHTML = 'Você também pode entrar <a href="/auth/login">com o Discord</a>, se a conta for a do dono.';
  document.title = pageName;
}

// Erro vindo do login com Google/GitHub
const qs = new URLSearchParams(window.location.search);
if (qs.get('erro')) { error.textContent = qs.get('erro'); error.hidden = false; history.replaceState(null, '', window.location.pathname); }

const LOGOS = {
  google: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>',
  github: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.2.8.8 1.2 1.9 1.2 3.1 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"/></svg>',
  microsoft: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M13 1h10v10H13z"/><path fill="#00A4EF" d="M1 13h10v10H1z"/><path fill="#FFB900" d="M13 13h10v10H13z"/></svg>',
  discord: '<svg viewBox="0 0 24 24" width="18" height="18" fill="#5865F2"><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.5 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2.1c-.7-.3-1.4-.6-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7zM8 15.4c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.6 8 10.6s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4z"/></svg>',
};
fetch('/auth/oauth/providers').then((r) => r.json()).then(({ providers }) => {
  if (!providers?.length) return;
  const box = document.getElementById('social-btns');
  for (const p of providers) {
    const a = document.createElement('a');
    a.className = 'btn btn-social';
    a.href = `/auth/oauth/${p.id}/start?mode=login&from=${isOwnerPage ? '/dono' : '/cliente'}`;
    a.innerHTML = `${LOGOS[p.id] || ''}<span></span>`;
    a.querySelector('span').textContent = p.label;
    box.appendChild(a);
  }
  document.getElementById('social').hidden = false;
}).catch(() => null);

fetch('/api/public/stats').then((r) => r.json()).then((s) => {
  if (s.brandName) {
    document.getElementById('brand-name').textContent = s.brandName;
    document.querySelectorAll('.brand-text').forEach((el) => { el.textContent = s.brandName; });
    document.title = `${pageName} — ${s.brandName}`;
  }
}).catch(() => null);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  error.hidden = true;
  const username = form.username.value.trim();
  if (!username || !password.value) {
    error.textContent = 'Preencha o usuário e a senha.';
    error.hidden = false;
    return;
  }
  submit.disabled = true;
  submit.textContent = 'Entrando...';
  try {
    const res = await fetch('/api/client-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, password: password.value }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Não foi possível entrar agora.');
    window.location.href = data.redirect || '/dashboard';
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
    password.value = '';
    password.focus();
    submit.disabled = false;
    submit.textContent = 'Entrar';
  }
});
