'use strict';

/**
 * DRN Suporte: qualquer pessoa abre um ticket pelo site (nome, projeto/empresa, contato, assunto,
 * mensagem) e acompanha por um link secreto. A equipe responde pela Central.
 *
 * Situação: open (esperando a equipe), answered (respondido, esperando o cliente), closed (encerrado).
 */
const crypto = require('node:crypto');
const { z } = require('zod');
const { get } = require('../database');
const logger = require('../utils/logger')('suporte');

const CATEGORIES = { problema: 'Problema', duvida: 'Dúvida', financeiro: 'Pagamento', pedido: 'Pedido novo', outro: 'Outro' };
const PRODUCTS = { 'bot-discord': 'Bot do Discord', assistente: 'DRN Assistente', site: 'Site', fivem: 'Cidade FiveM', outro: 'Outro' };
const MAX_OPEN_PER_IP = 5;

class SupportError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const text = (min, max, label) => z.string({ error: `Preencha: ${label}.` }).trim().min(min, `Preencha: ${label}.`).max(max, `${label}: no máximo ${max} letras.`);
const createSchema = z.object({
  name: text(2, 80, 'seu nome'),
  company: text(2, 100, 'nome do projeto ou empresa'),
  contact: text(3, 120, 'e-mail, WhatsApp ou Discord para contato'),
  category: z.enum(Object.keys(CATEGORIES)).default('duvida'),
  product: z.enum(Object.keys(PRODUCTS)).default('outro'),
  subject: text(3, 120, 'assunto'),
  message: text(5, 4000, 'mensagem'),
  website: z.string().max(200).optional(), // armadilha para robôs: pessoas não veem este campo
});

const protocol = (id) => `DRN-${String(id).padStart(5, '0')}`;
const hashIp = (ip) => crypto.createHash('sha256').update(`support:${ip || ''}`).digest('hex').slice(0, 32);
const notify = () => require('./notify');

function msgs(ticketId) {
  return get().prepare('SELECT id, sender, text, created_at FROM support_messages WHERE ticket_id = ? ORDER BY id').all(ticketId);
}

function addMessage(ticketId, sender, body) {
  const now = Date.now();
  get().prepare('INSERT INTO support_messages (ticket_id, sender, text, created_at) VALUES (?, ?, ?, ?)').run(ticketId, sender, body, now);
  return now;
}

/** O que o cliente vê (sem dados internos). */
function publicView(t) {
  return {
    protocol: protocol(t.id), name: t.name, company: t.company, category: CATEGORIES[t.category] || t.category, product: PRODUCTS[t.product] || t.product,
    subject: t.subject, status: t.status, created_at: t.created_at, updated_at: t.updated_at,
    messages: msgs(t.id).map((m) => ({ id: m.id, from: m.sender === 'staff' ? 'staff' : m.sender === 'system' ? 'system' : 'me', text: m.text, created_at: m.created_at })),
  };
}

function adminView(t, { withMessages = false } = {}) {
  return {
    id: t.id, protocol: protocol(t.id), name: t.name, company: t.company, contact: t.contact,
    category: t.category, category_label: CATEGORIES[t.category] || t.category, product: t.product, product_label: PRODUCTS[t.product] || t.product,
    subject: t.subject, status: t.status, unread: t.unread, created_at: t.created_at, updated_at: t.updated_at, closed_at: t.closed_at,
    ...(withMessages ? { messages: msgs(t.id) } : {}),
  };
}

const byToken = (token) => {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw new SupportError('Ticket não encontrado.', 404);
  const t = get().prepare('SELECT * FROM support_tickets WHERE token = ?').get(token);
  if (!t) throw new SupportError('Ticket não encontrado.', 404);
  return t;
};
const byId = (id) => {
  const t = get().prepare('SELECT * FROM support_tickets WHERE id = ?').get(Number(id));
  if (!t) throw new SupportError('Ticket não encontrado.', 404);
  return t;
};

// ───────────── Público (site) ─────────────

function create(body, ip) {
  const r = createSchema.safeParse(body || {});
  if (!r.success) throw new SupportError(r.error.issues[0]?.message || 'Confira os campos.');
  const d = r.data;
  if (d.website) throw new SupportError('Não foi possível abrir o ticket.'); // robô
  const ipHash = hashIp(ip);
  const open = get().prepare("SELECT COUNT(*) AS n FROM support_tickets WHERE ip_hash = ? AND status != 'closed'").get(ipHash).n;
  if (open >= MAX_OPEN_PER_IP) throw new SupportError('Você já tem vários tickets abertos. Responda neles ou espere a equipe encerrar.', 429);
  const now = Date.now();
  const token = crypto.randomBytes(18).toString('base64url');
  const res = get().prepare(`INSERT INTO support_tickets (token, name, company, contact, category, product, subject, status, unread, ip_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open', 1, ?, ?, ?)`).run(token, d.name, d.company, d.contact, d.category, d.product, d.subject, ipHash, now, now);
  const id = res.lastInsertRowid;
  addMessage(id, 'customer', d.message);
  notify().push({ kind: 'support', title: `Novo ticket ${protocol(id)}: ${d.subject}`, body: `${d.name} • ${d.company} (${CATEGORIES[d.category]})`, link: `/dashboard/central/support?t=${id}`, dedupe: `support:new:${id}` });
  logger.info(`Ticket ${protocol(id)} aberto por ${d.name} (${d.company}).`);
  return { protocol: protocol(id), token };
}

function view(token) {
  return publicView(byToken(token));
}

function customerReply(token, body) {
  const t = byToken(token);
  const msg = String(body?.text || '').trim();
  if (msg.length < 1) throw new SupportError('Escreva a mensagem.');
  if (msg.length > 4000) throw new SupportError('Mensagem muito longa (máximo 4000 letras).');
  const last = get().prepare("SELECT COUNT(*) AS n FROM support_messages WHERE ticket_id = ? AND sender = 'customer' AND created_at > ?").get(t.id, Date.now() - 10 * 60_000).n;
  if (last >= 15) throw new SupportError('Muitas mensagens seguidas. Espere a equipe responder.', 429);
  const now = addMessage(t.id, 'customer', msg);
  get().prepare("UPDATE support_tickets SET status = 'open', unread = unread + 1, updated_at = ?, closed_at = NULL WHERE id = ?").run(now, t.id);
  notify().push({ kind: 'support', title: `${protocol(t.id)}: nova mensagem de ${t.name}`, body: msg.slice(0, 160), link: `/dashboard/central/support?t=${t.id}`, dedupe: `support:msg:${t.id}:${now}` });
  return publicView(byId(t.id));
}

function customerClose(token) {
  const t = byToken(token);
  const now = Date.now();
  get().prepare("UPDATE support_tickets SET status = 'closed', closed_at = ?, updated_at = ? WHERE id = ?").run(now, now, t.id);
  addMessage(t.id, 'system', 'O cliente marcou como resolvido.');
  return publicView(byId(t.id));
}

// ───────────── Equipe (Central) ─────────────

function list({ status } = {}) {
  const where = status && ['open', 'answered', 'closed'].includes(status) ? 'WHERE status = ?' : "WHERE status != 'closed'";
  const args = status && ['open', 'answered', 'closed'].includes(status) ? [status] : [];
  const rows = get().prepare(`SELECT * FROM support_tickets ${status === 'all' ? '' : where} ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END, updated_at DESC LIMIT 300`).all(...(status === 'all' ? [] : args));
  const counts = Object.fromEntries(get().prepare('SELECT status, COUNT(*) AS n FROM support_tickets GROUP BY status').all().map((r) => [r.status, r.n]));
  return { rows: rows.map((t) => adminView(t)), counts: { open: counts.open || 0, answered: counts.answered || 0, closed: counts.closed || 0 } };
}

function open(id) {
  const t = byId(id);
  if (t.unread) get().prepare('UPDATE support_tickets SET unread = 0 WHERE id = ?').run(t.id);
  return adminView({ ...t, unread: 0 }, { withMessages: true });
}

function staffReply(id, body) {
  const t = byId(id);
  const msg = String(body?.text || '').trim();
  if (!msg) throw new SupportError('Escreva a resposta.');
  if (msg.length > 4000) throw new SupportError('Resposta muito longa (máximo 4000 letras).');
  const now = addMessage(t.id, 'staff', msg);
  get().prepare("UPDATE support_tickets SET status = 'answered', unread = 0, updated_at = ?, closed_at = NULL WHERE id = ?").run(now, t.id);
  return open(t.id);
}

function setStatus(id, status) {
  if (!['open', 'answered', 'closed'].includes(status)) throw new SupportError('Situação inválida.');
  const t = byId(id);
  const now = Date.now();
  get().prepare('UPDATE support_tickets SET status = ?, updated_at = ?, closed_at = ? WHERE id = ?').run(status, now, status === 'closed' ? now : null, t.id);
  if (status === 'closed') addMessage(t.id, 'system', 'A equipe encerrou o ticket.');
  return open(t.id);
}

function remove(id) {
  byId(id);
  get().prepare('DELETE FROM support_tickets WHERE id = ?').run(Number(id));
}

/** Link do ticket para mandar ao cliente (caso ele perca). */
function linkOf(id) {
  const t = byId(id);
  return `/suporte/t/${t.token}`;
}

module.exports = { CATEGORIES, PRODUCTS, SupportError, create, view, customerReply, customerClose, list, open, staffReply, setStatus, remove, linkOf, protocol };
