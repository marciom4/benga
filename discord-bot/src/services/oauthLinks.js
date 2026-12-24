'use strict';

/**
 * Contas conectadas (Google, GitHub, Microsoft, Discord) para entrar no painel sem senha.
 * Fica no banco do bot (o mesmo das contas de clientes, com backup). O painel faz o OAuth e só
 * pede aqui para ligar a conta ou descobrir de quem ela é.
 *
 * subject: 'owner' (dono do bot) ou 'client:<id>' (conta da Área do Cliente).
 */
const { get } = require('../database');

const PROVIDERS = ['google', 'github', 'microsoft', 'discord'];

class OAuthError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const clean = (v, max) => (v == null ? null : String(v).slice(0, max));

function checkSubject(subject) {
  if (subject === 'owner') return subject;
  const m = /^client:(\d{1,10})$/.exec(String(subject || ''));
  if (!m) throw new OAuthError('Conta inválida.');
  const acc = require('../database/repositories/clientAccounts').find(Number(m[1]));
  if (!acc) throw new OAuthError('Conta não encontrada.', 404);
  return subject;
}

function checkProvider(provider) {
  if (!PROVIDERS.includes(provider)) throw new OAuthError('Serviço não suportado.');
  return provider;
}

/** Liga a conta externa a quem está logado. Uma conta externa só pode estar ligada a uma pessoa. */
function link({ provider, providerId, email, name, subject }) {
  checkProvider(provider);
  checkSubject(subject);
  const pid = clean(providerId, 100);
  if (!pid) throw new OAuthError('Conta externa inválida.');
  const d = get();
  const other = d.prepare('SELECT subject FROM oauth_links WHERE provider = ? AND provider_user_id = ?').get(provider, pid);
  if (other && other.subject !== subject) throw new OAuthError('Essa conta já está ligada a outro usuário do painel.', 409);
  d.prepare('DELETE FROM oauth_links WHERE provider = ? AND subject = ?').run(provider, subject);
  d.prepare('INSERT INTO oauth_links (provider, provider_user_id, subject, email, name, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(provider, pid, subject, clean(email, 200), clean(name, 100), Date.now());
  return list(subject);
}

/** Quem entra com essa conta externa: { owner: true } ou { account } (sessão do cliente). */
function resolve({ provider, providerId }) {
  checkProvider(provider);
  const row = get().prepare('SELECT * FROM oauth_links WHERE provider = ? AND provider_user_id = ?').get(provider, clean(providerId, 100));
  if (!row) throw new OAuthError('Essa conta ainda não está ligada a nenhum usuário do painel. Entre com usuário e senha e ligue em Configurações.', 404);
  get().prepare('UPDATE oauth_links SET last_login_at = ? WHERE id = ?').run(Date.now(), row.id);
  if (row.subject === 'owner') return { owner: true };
  const repo = require('../database/repositories/clientAccounts');
  const acc = repo.find(Number(row.subject.slice(7)));
  if (!acc) throw new OAuthError('A conta ligada não existe mais.', 404);
  if (!acc.enabled) throw new OAuthError('Esta conta está desativada. Fale com o suporte.', 403);
  repo.update(acc.id, { last_login_at: Date.now() });
  return { account: require('./clientAccounts').sessionOf(acc) };
}

function list(subject) {
  return get().prepare('SELECT provider, email, name, created_at, last_login_at FROM oauth_links WHERE subject = ? ORDER BY provider').all(subject);
}

function unlink(subject, provider) {
  checkProvider(provider);
  get().prepare('DELETE FROM oauth_links WHERE provider = ? AND subject = ?').run(provider, subject);
  return list(subject);
}

/** Apaga as ligações de uma conta de cliente removida. */
function removeSubject(subject) {
  get().prepare('DELETE FROM oauth_links WHERE subject = ?').run(subject);
}

/** Quem é a pessoa da sessão, para as contas conectadas. */
function subjectOf(session) {
  if (session?.admin || session?.user?.ownerOk) return 'owner';
  if (session?.client?.id) return `client:${session.client.id}`;
  return null;
}

module.exports = { PROVIDERS, OAuthError, link, resolve, list, unlink, removeSubject, subjectOf };
