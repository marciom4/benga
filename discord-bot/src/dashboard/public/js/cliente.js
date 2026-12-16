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
