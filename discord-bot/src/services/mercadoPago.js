'use strict';

/**
 * Pix automático pelo Mercado Pago. Cada servidor usa a própria conta: a chave de acesso
 * (Access Token) fica guardada criptografada e nunca volta para o painel.
 * O bot cria a cobrança Pix (QR Code + copia e cola) e confere sozinho se foi paga.
 */
const crypto = require('node:crypto');
const { DateTime } = require('luxon');
const { encrypt, decrypt } = require('./crypto');
const { get } = require('../database');

const API = 'https://api.mercadopago.com';
const NAME = 'mercadopago';

class PixError extends Error {}

/** Os erros mais comuns do Mercado Pago, explicados em português. */
function explain(cause) {
  const c = cause.toLowerCase();
  if (c.includes('financial identity')) return 'a conta do Mercado Pago que recebe não está liberada para cobrar por Pix: falta cadastrar uma chave Pix ou terminar a verificação de identidade da conta (no app do Mercado Pago).';
  if (c.includes('key enabled for qr') || c.includes('without key') || c.includes('pix key')) return 'a conta do Mercado Pago não tem chave Pix cadastrada. Cadastre uma no app (Pix → Minhas chaves).';
  if (c.includes('payer email forbidden') || c.includes('invalid users involved') || c.includes('cannot pay to yourself') || c.includes('same user')) return 'o e-mail do comprador é o mesmo da conta que recebe. Para testar, use outro e-mail na compra.';
  if (c.includes('unauthorized use of live credentials') || c.includes('live credentials')) return 'as credenciais de produção ainda não foram ativadas na aplicação do Mercado Pago.';
  if (c.includes('date_of_expiration')) return `data de vencimento recusada (${cause}).`;
  if (c.includes('transaction_amount')) return 'valor inválido (o mínimo costuma ser R$ 0,01).';
  return cause;
}

async function call(token, path, { method = 'GET', body, idempotency } = {}) {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  if (idempotency) headers['X-Idempotency-Key'] = idempotency;
  let res;
  try {
    res = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000) });
  } catch (err) {
    throw new PixError(`Não consegui falar com o Mercado Pago (${err.name === 'TimeoutError' ? 'demorou demais' : err.message}).`);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) throw new PixError('A chave do Mercado Pago foi recusada. Confira se copiou o Access Token de produção certo.');
  if (!res.ok) {
    const cause = String(data?.cause?.[0]?.description || data?.message || `erro ${res.status}`);
    throw new PixError(`Mercado Pago recusou: ${explain(cause)}`);
  }
  return data;
}

// ───────────── Chave de cada servidor ─────────────

function tokenOf(guildId) {
  const row = get().prepare('SELECT value FROM guild_secrets WHERE guild_id = ? AND name = ?').get(guildId, NAME);
  return row ? decrypt(row.value) : null;
}

function status(guildId) {
  const row = get().prepare('SELECT meta, updated_at FROM guild_secrets WHERE guild_id = ? AND name = ?').get(guildId, NAME);
  if (!row) return { configured: false };
  let meta = {};
  try { meta = JSON.parse(row.meta || '{}'); } catch { /* ignore */ }
  return { configured: true, account: meta.account || null, last4: meta.last4 || null, test: !!meta.test, updatedAt: row.updated_at };
}

/** Confere a chave no Mercado Pago e guarda. Devolve o nome da conta. */
async function saveToken(guildId, raw) {
  const token = String(raw || '').trim();
  if (!/^(APP_USR|TEST)-[\w-]{20,}$/.test(token)) throw new PixError('Isso não parece um Access Token do Mercado Pago. Ele começa com APP_USR-.');
  const me = await call(token, '/users/me');
  const meta = { account: me.nickname || me.email || String(me.id || ''), last4: token.slice(-4), test: token.startsWith('TEST-') };
  get().prepare(`INSERT INTO guild_secrets (guild_id, name, value, meta, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(guild_id, name) DO UPDATE SET value = excluded.value, meta = excluded.meta, updated_at = excluded.updated_at`)
    .run(guildId, NAME, encrypt(token), JSON.stringify(meta), Date.now());
  return status(guildId);
}

function removeToken(guildId) {
  get().prepare('DELETE FROM guild_secrets WHERE guild_id = ? AND name = ?').run(guildId, NAME);
}

// ───────────── Cobranças ─────────────

/** Cria a cobrança Pix. Devolve { id, status, qrCode, qrBase64, ticketUrl, expiresAt }. */
async function createPix(guildId, { amount, description, email, reference, minutes = 30 }) {
  const token = tokenOf(guildId);
  if (!token) throw new PixError('O Pix automático não está configurado neste servidor.');
  const expires = new Date(Date.now() + minutes * 60_000);
  const data = await call(token, '/v1/payments', {
    method: 'POST',
    idempotency: crypto.randomUUID(),
    body: {
      transaction_amount: Math.round(Number(amount) * 100) / 100,
      description: String(description).slice(0, 200),
      payment_method_id: 'pix',
      payer: { email },
      external_reference: String(reference),
      date_of_expiration: DateTime.fromJSDate(expires).setZone('America/Sao_Paulo').toFormat("yyyy-MM-dd'T'HH:mm:ss.SSSZZ"),
    },
  });
  const tx = data.point_of_interaction?.transaction_data || {};
  if (!tx.qr_code) throw new PixError('O Mercado Pago não devolveu o código Pix. Confira se a conta tem chave Pix cadastrada.');
  return { id: String(data.id), status: data.status, qrCode: tx.qr_code, qrBase64: tx.qr_code_base64 || null, ticketUrl: tx.ticket_url || null, expiresAt: expires.getTime() };
}

/** Situação de uma cobrança: approved, pending, cancelled, rejected, expired... */
async function paymentStatus(guildId, id) {
  const token = tokenOf(guildId);
  if (!token) throw new PixError('O Pix automático não está configurado neste servidor.');
  const data = await call(token, `/v1/payments/${encodeURIComponent(id)}`);
  return { status: data.status, detail: data.status_detail, amount: data.transaction_amount };
}

module.exports = { status, saveToken, removeToken, createPix, paymentStatus, tokenOf, PixError };
