'use strict';

/**
 * Avisos da Central DRN (o sino): vendas, entregas de bot, vencimentos, bots fora do ar, tarefas.
 * Ficam no banco do bot; o painel busca de tempos em tempos.
 */
const { get } = require('../database');
const logger = require('../utils/logger')('avisos');

const DAY = 86_400_000;
const KEEP = 500;

const KINDS = {
  sale: '💰', delivery: '🤖', expiring: '⏰', expired: '⛔', bot: '🔌', task: '📋', payment: '💳', security: '🛡️', support: '🎫', info: 'ℹ️',
};

/** Cria um aviso. `dedupe` evita repetir o mesmo aviso (ex.: "vence-em-3-dias:12"). */
function push({ kind = 'info', title, body = '', link = null, dedupe = null }) {
  try {
    const r = get().prepare('INSERT OR IGNORE INTO biz_notifications (kind, title, body, link, dedupe, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(KINDS[kind] ? kind : 'info', String(title).slice(0, 140), String(body || '').slice(0, 600), link, dedupe, Date.now());
    if (r.changes) {
      get().prepare(`DELETE FROM biz_notifications WHERE id NOT IN (SELECT id FROM biz_notifications ORDER BY id DESC LIMIT ${KEEP})`).run();
      require('./eventBus').emit('biz:notification', { id: r.lastInsertRowid });
    }
    return !!r.changes;
  } catch (err) {
    logger.warn(`Não consegui guardar o aviso: ${err.message}`);
    return false;
  }
}

function list({ limit = 50, unread = false } = {}) {
  const rows = get().prepare(`SELECT * FROM biz_notifications ${unread ? 'WHERE read_at IS NULL' : ''} ORDER BY id DESC LIMIT ?`).all(Math.min(200, Math.max(1, Number(limit) || 50)));
  const count = get().prepare('SELECT COUNT(*) AS c FROM biz_notifications WHERE read_at IS NULL').get().c;
  return { unread: count, rows: rows.map((r) => ({ ...r, icon: KINDS[r.kind] || KINDS.info })) };
}

function markRead(id) {
  if (id === 'all') get().prepare('UPDATE biz_notifications SET read_at = ? WHERE read_at IS NULL').run(Date.now());
  else get().prepare('UPDATE biz_notifications SET read_at = COALESCE(read_at, ?) WHERE id = ?').run(Date.now(), Number(id));
  return list({ limit: 1 }).unread;
}

function clear() {
  get().prepare('DELETE FROM biz_notifications WHERE read_at IS NOT NULL').run();
  return { ok: true };
}

// ───────── Meta e preferências da Central (chave → valor) ─────────
const meta = {
  get: (key, fallback = null) => { const r = get().prepare('SELECT value FROM biz_meta WHERE key = ?').get(key); if (!r) return fallback; try { return JSON.parse(r.value); } catch { return fallback; } },
  set: (key, value) => get().prepare('INSERT INTO biz_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value)),
};

/** O servidor é do dono do bot (dono ou dono do bot como administrador)? Só esses geram avisos de venda. */
async function isOwnerGuild(guild) {
  try {
    const ids = await require('./ownerService').ownerIds(guild.client);
    if (ids.includes(guild.ownerId)) return true;
    const { PermissionFlagsBits } = require('discord.js');
    for (const id of ids) {
      const m = guild.members.cache.get(id) || await guild.members.fetch(id).catch(() => null);
      if (m?.permissions.has(PermissionFlagsBits.Administrator)) return true;
    }
  } catch { /* sem dados */ }
  return false;
}

/** Uma vez por dia: tarefas atrasadas ou para hoje e hospedagens atrasadas. */
function daily() {
  const today = new Date().toISOString().slice(0, 10);
  if (meta.get('daily:last') === today) return;
  meta.set('daily:last', today);
  const now = Date.now();
  const db = get();
  const due = db.prepare("SELECT * FROM biz_tasks WHERE status != 'done' AND due_date IS NOT NULL AND due_date < ?").all(now + DAY);
  const late = due.filter((t) => t.due_date < now);
  if (late.length) push({ kind: 'task', title: `${late.length} tarefa(s) atrasada(s)`, body: late.slice(0, 5).map((t) => `• ${t.title}`).join('\n'), link: '/dashboard/central/tasks', dedupe: `tasks-late:${today}` });
  const soon = due.filter((t) => t.due_date >= now);
  if (soon.length) push({ kind: 'task', title: `${soon.length} tarefa(s) para hoje`, body: soon.slice(0, 5).map((t) => `• ${t.title}`).join('\n'), link: '/dashboard/central/tasks', dedupe: `tasks-today:${today}` });
  const hosting = db.prepare("SELECT title FROM biz_deals WHERE status != 'cancelado' AND hosting_monthly > 0 AND (hosting_paid_until IS NULL OR hosting_paid_until < ?)").all(now);
  if (hosting.length) push({ kind: 'payment', title: `${hosting.length} hospedagem(ns) em atraso`, body: hosting.slice(0, 5).map((d) => `• ${d.title}`).join('\n'), link: '/dashboard/central/sales', dedupe: `hosting-late:${today}` });
}

module.exports = { push, list, markRead, clear, meta, isOwnerGuild, daily, KINDS };
