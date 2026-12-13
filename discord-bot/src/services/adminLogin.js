'use strict';

const crypto = require('crypto');

/**
 * Login do dono com usuário e senha (ADMIN_USERNAME e ADMIN_PASSWORD no .env do painel).
 * Quem entra assim é dono do bot: vê as páginas de dono e gerencia todos os servidores dos bots.
 */
const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60_000;
let failures = 0;
let lockedUntil = 0;

class AdminLoginError extends Error {
  constructor(message, status = 401) { super(message); this.status = status; }
}

const settings = () => ({
  username: String(process.env.ADMIN_USERNAME || '').trim(),
  password: String(process.env.ADMIN_PASSWORD || ''),
});

const enabled = () => { const s = settings(); return !!(s.username && s.password.length >= 6); };
const sameText = (a, b) => crypto.timingSafeEqual(
  crypto.createHash('sha256').update(String(a)).digest(),
  crypto.createHash('sha256').update(String(b)).digest(),
);

/** O usuário digitado é o do dono? (sem diferenciar maiúsculas) */
function isAdminUsername(username) {
  return enabled() && String(username || '').trim().toLowerCase() === settings().username.toLowerCase();
}

function verify({ username, password } = {}) {
  if (!isAdminUsername(username)) throw new AdminLoginError('Usuário ou senha incorretos.');
  if (lockedUntil > Date.now()) {
    const min = Math.ceil((lockedUntil - Date.now()) / 60_000);
    throw new AdminLoginError(`Muitas tentativas erradas. Tente de novo em ${min} minuto(s).`, 429);
  }
  if (!sameText(password || '', settings().password)) {
    failures += 1;
    if (failures >= LOCK_AFTER) { failures = 0; lockedUntil = Date.now() + LOCK_MS; }
    throw new AdminLoginError('Usuário ou senha incorretos.');
  }
  failures = 0;
  lockedUntil = 0;
  return { username: settings().username };
}

module.exports = { enabled, isAdminUsername, verify, AdminLoginError, _reset: () => { failures = 0; lockedUntil = 0; } };
