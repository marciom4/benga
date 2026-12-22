'use strict';

/**
 * Central DRN: gestão do negócio do dono (projetos, clientes, vendas, financeiro e tarefas).
 * Fica no banco do bot, como o resto. Valores em centavos; datas em milissegundos.
 */
const { z } = require('zod');
const { DateTime } = require('luxon');
const { get } = require('../database');

const ZONE = 'America/Sao_Paulo';
const DAY = 86_400_000;

class BizError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const text = (max) => z.string().trim().max(max).default('');
const money = z.coerce.number().min(0, 'Valor não pode ser negativo.').max(10_000_000, 'Valor alto demais.').transform((v) => Math.round(v * 100));
const date = z.union([z.coerce.number().int().positive(), z.null()]).default(null);
const ref = z.union([z.coerce.number().int().positive(), z.null()]).default(null);

const SCHEMAS = {
  projects: z.object({
    name: z.string().trim().min(1, 'Dê um nome ao projeto.').max(60),
    color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Cor inválida.').default('#39ff88'),
    kind: z.enum(['bot', 'site', 'fivem', 'servico', 'outro']).default('outro'),
    notes: text(1000),
    archived: z.coerce.boolean().default(false).transform((v) => (v ? 1 : 0)),
  }),
  clients: z.object({
    name: z.string().trim().min(1, 'Coloque o nome do cliente.').max(80),
    discord: text(80), whatsapp: text(30), email: text(120),
    project_id: ref, notes: text(2000),
  }),
  deals: z.object({
    title: z.string().trim().min(1, 'Diga o que foi vendido.').max(100),
    client_id: ref, project_id: ref,
    total: money.default(0), hosting_monthly: money.default(0),
    status: z.enum(['proposta', 'andamento', 'entregue', 'cancelado']).default('andamento'),
    due_date: date, notes: text(2000),
  }),
  entries: z.object({
    kind: z.enum(['in', 'out']),
    amount: money.refine((v) => v > 0, 'Coloque um valor maior que zero.'),
    category: text(40), description: text(200),
    date: z.coerce.number().int().positive().default(() => Date.now()),
    project_id: ref, client_id: ref, deal_id: ref,
  }),
  tasks: z.object({
    title: z.string().trim().min(1, 'Escreva a tarefa.').max(140),
    description: text(2000),
    status: z.enum(['todo', 'doing', 'done']).default('todo'),
    priority: z.enum(['baixa', 'normal', 'alta']).default('normal'),
    due_date: date, project_id: ref, deal_id: ref, client_id: ref,
  }),
};
const TABLE = { projects: 'biz_projects', clients: 'biz_clients', deals: 'biz_deals', entries: 'biz_entries', tasks: 'biz_tasks' };

function parse(kind, body, partial = false) {
  const schema = partial ? SCHEMAS[kind].partial() : SCHEMAS[kind];
  const r = schema.safeParse(body || {});
  if (!r.success) throw new BizError(r.error.issues[0].message);
  return r.data;
}

function find(kind, id) {
  const row = get().prepare(`SELECT * FROM ${TABLE[kind]} WHERE id = ?`).get(id);
  if (!row) throw new BizError('Não encontrado.', 404);
  return row;
}

function create(kind, body) {
  if (!TABLE[kind]) throw new BizError('Tipo inválido.', 404);
  const d = { ...parse(kind, body), created_at: Date.now() };
  if (kind === 'tasks' && d.status === 'done') d.done_at = Date.now();
  const keys = Object.keys(d);
  const info = get().prepare(`INSERT INTO ${TABLE[kind]} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((k) => d[k]));
  return find(kind, info.lastInsertRowid);
}

function update(kind, id, body) {
  if (!TABLE[kind]) throw new BizError('Tipo inválido.', 404);
  const before = find(kind, id);
  const d = parse(kind, body, true);
  // Campos que não vieram ficam como estão (o partial do zod ainda aplica os defaults).
  for (const k of Object.keys(d)) if (body?.[k] === undefined) delete d[k];
  if (kind === 'tasks' && d.status) d.done_at = d.status === 'done' ? (before.done_at || Date.now()) : null;
  const keys = Object.keys(d);
  if (keys.length) get().prepare(`UPDATE ${TABLE[kind]} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => d[k]), id);
  return find(kind, id);
}

function remove(kind, id) {
  if (!TABLE[kind]) throw new BizError('Tipo inválido.', 404);
  find(kind, id);
  const db = get();
  db.transaction(() => {
    db.prepare(`DELETE FROM ${TABLE[kind]} WHERE id = ?`).run(id);
    // Solta as ligações (o histórico financeiro continua).
    const col = { projects: 'project_id', clients: 'client_id', deals: 'deal_id' }[kind];
    if (col) for (const t of ['biz_clients', 'biz_deals', 'biz_entries', 'biz_tasks']) {
      const cols = db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
      if (cols.includes(col)) db.prepare(`UPDATE ${t} SET ${col} = NULL WHERE ${col} = ?`).run(id);
    }
  })();
  return { ok: true };
}

const parts = (d) => { const deposit = Math.round(d.total / 2); return { deposit, final: d.total - deposit }; };

function dealView(d) {
  const p = parts(d);
  const now = Date.now();
  const hosting = d.hosting_monthly > 0 && d.status !== 'cancelado';
  return {
    ...d, ...p,
    received: (d.deposit_paid_at ? p.deposit : 0) + (d.final_paid_at ? p.final : 0),
    pending: d.status === 'cancelado' ? 0 : (d.deposit_paid_at ? 0 : p.deposit) + (d.final_paid_at ? 0 : p.final),
    hosting_late: hosting && (!d.hosting_paid_until || d.hosting_paid_until < now),
  };
}

/** Registra um pagamento da venda e lança no financeiro. part: deposit | final | hosting */
function pay(dealId, { part, amount, date: when } = {}) {
  const d = find('deals', dealId);
  const at = Number(when) > 0 ? Number(when) : Date.now();
  const p = parts(d);
  const db = get();
  let value; let label;
  if (part === 'deposit') {
    if (d.deposit_paid_at) throw new BizError('A entrada já foi recebida.');
    value = p.deposit; label = 'Entrada (50%)';
  } else if (part === 'final') {
    if (d.final_paid_at) throw new BizError('O pagamento final já foi recebido.');
    value = p.final; label = 'Pagamento final (50%)';
  } else if (part === 'hosting') {
    if (!d.hosting_monthly) throw new BizError('Essa venda não tem mensalidade.');
    value = d.hosting_monthly; label = 'Mensalidade';
  } else throw new BizError('Pagamento inválido.');
  if (amount !== undefined && amount !== null && amount !== '') value = SCHEMAS.entries.shape.amount.parse(amount);
  db.transaction(() => {
    if (part === 'deposit') db.prepare('UPDATE biz_deals SET deposit_paid_at = ? WHERE id = ?').run(at, d.id);
    if (part === 'final') db.prepare("UPDATE biz_deals SET final_paid_at = ?, status = CASE WHEN status = 'cancelado' THEN status ELSE 'entregue' END WHERE id = ?").run(at, d.id);
    if (part === 'hosting') {
      const base = d.hosting_paid_until && d.hosting_paid_until > at ? d.hosting_paid_until : at;
      const next = DateTime.fromMillis(base, { zone: ZONE }).plus({ months: 1 }).toMillis();
      db.prepare('UPDATE biz_deals SET hosting_paid_until = ? WHERE id = ?').run(next, d.id);
    }
    if (value > 0) {
      db.prepare('INSERT INTO biz_entries (kind, amount, category, description, date, project_id, client_id, deal_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run('in', value, part === 'hosting' ? 'Hospedagem' : 'Venda', `${label} · ${d.title}`, at, d.project_id, d.client_id, d.id, Date.now());
    }
  })();
  return dealView(find('deals', d.id));
}

/** Desfaz um pagamento marcado por engano (apaga o lançamento ligado a ele). */
function unpay(dealId, part) {
  const d = find('deals', dealId);
  const db = get();
  const col = { deposit: 'deposit_paid_at', final: 'final_paid_at' }[part];
  if (!col) throw new BizError('Pagamento inválido.');
  if (!d[col]) throw new BizError('Esse pagamento não foi marcado.');
  const label = part === 'deposit' ? 'Entrada (50%)' : 'Pagamento final (50%)';
  db.transaction(() => {
    db.prepare(`UPDATE biz_deals SET ${col} = NULL WHERE id = ?`).run(d.id);
    const e = db.prepare("SELECT id FROM biz_entries WHERE deal_id = ? AND description LIKE ? ORDER BY id DESC LIMIT 1").get(d.id, `${label}%`);
    if (e) db.prepare('DELETE FROM biz_entries WHERE id = ?').run(e.id);
  })();
  return dealView(find('deals', d.id));
}

function monthRange(ym) {
  const m = /^\d{4}-\d{2}$/.test(ym || '') ? DateTime.fromFormat(ym, 'yyyy-MM', { zone: ZONE }) : DateTime.now().setZone(ZONE);
  const start = m.startOf('month');
  return { ym: start.toFormat('yyyy-MM'), start: start.toMillis(), end: start.plus({ months: 1 }).toMillis() };
}

function sumBetween(kind, start, end) {
  return get().prepare('SELECT COALESCE(SUM(amount),0) AS s FROM biz_entries WHERE kind = ? AND date >= ? AND date < ?').get(kind, start, end).s;
}

function series(months = 6) {
  const now = DateTime.now().setZone(ZONE).startOf('month');
  return Array.from({ length: months }, (_, i) => {
    const s = now.minus({ months: months - 1 - i });
    const a = s.toMillis(); const b = s.plus({ months: 1 }).toMillis();
    return { month: s.toFormat('yyyy-MM'), label: s.setLocale('pt-BR').toFormat('LLL'), in: sumBetween('in', a, b), out: sumBetween('out', a, b) };
  });
}

function lists() {
  const db = get();
  return {
    projects: db.prepare('SELECT * FROM biz_projects ORDER BY archived, name COLLATE NOCASE').all(),
    clients: db.prepare('SELECT * FROM biz_clients ORDER BY name COLLATE NOCASE').all(),
  };
}

function overview() {
  const db = get();
  const m = monthRange();
  const now = Date.now();
  const deals = db.prepare("SELECT * FROM biz_deals WHERE status != 'cancelado'").all().map(dealView);
  const tasks = db.prepare("SELECT * FROM biz_tasks WHERE status != 'done' ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date, id").all();
  const monthIn = sumBetween('in', m.start, m.end);
  const monthOut = sumBetween('out', m.start, m.end);
  return {
    month: m.ym,
    monthIn, monthOut, profit: monthIn - monthOut,
    receivable: deals.reduce((a, d) => a + d.pending, 0),
    mrr: deals.filter((d) => d.hosting_monthly > 0).reduce((a, d) => a + d.hosting_monthly, 0),
    hostingLate: deals.filter((d) => d.hosting_late),
    toReceive: deals.filter((d) => d.pending > 0).sort((a, b) => (a.due_date || Infinity) - (b.due_date || Infinity)).slice(0, 8),
    dealsOpen: deals.filter((d) => d.status === 'andamento' || d.status === 'proposta').length,
    tasksOpen: tasks.length,
    tasksLate: tasks.filter((t) => t.due_date && t.due_date < now).length,
    nextTasks: tasks.slice(0, 8),
    series: series(6),
    goal: require('./notify').meta.get('goal:monthly', 0),
    counts: {
      clients: db.prepare('SELECT COUNT(*) AS c FROM biz_clients').get().c,
      projects: db.prepare('SELECT COUNT(*) AS c FROM biz_projects WHERE archived = 0').get().c,
    },
    ...lists(),
  };
}

function dealsList({ status, client_id: clientId, project_id: projectId } = {}) {
  const where = []; const args = [];
  if (status) { where.push('status = ?'); args.push(status); }
  if (Number(clientId)) { where.push('client_id = ?'); args.push(Number(clientId)); }
  if (Number(projectId)) { where.push('project_id = ?'); args.push(Number(projectId)); }
  const rows = get().prepare(`SELECT * FROM biz_deals ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY CASE status WHEN 'andamento' THEN 0 WHEN 'proposta' THEN 1 WHEN 'entregue' THEN 2 ELSE 3 END, created_at DESC`).all(...args);
  return { rows: rows.map(dealView), ...lists() };
}

function clientsList() {
  const db = get();
  const rows = db.prepare('SELECT * FROM biz_clients ORDER BY name COLLATE NOCASE').all();
  const deals = db.prepare('SELECT * FROM biz_deals').all().map(dealView);
  return {
    rows: rows.map((c) => {
      const mine = deals.filter((d) => d.client_id === c.id);
      return { ...c, deals: mine.length, spent: db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM biz_entries WHERE client_id = ? AND kind = 'in'").get(c.id).s, pending: mine.reduce((a, d) => a + d.pending, 0), hostingLate: mine.some((d) => d.hosting_late) };
    }),
    ...lists(),
  };
}

function finance(ym) {
  const m = monthRange(ym);
  const db = get();
  const rows = db.prepare('SELECT * FROM biz_entries WHERE date >= ? AND date < ? ORDER BY date DESC, id DESC').all(m.start, m.end);
  const byCat = {};
  for (const r of rows) {
    const k = JSON.stringify([r.kind, r.category || 'Sem categoria']);
    byCat[k] = (byCat[k] || 0) + r.amount;
  }
  const categories = Object.entries(byCat).map(([k, v]) => { const [kind, category] = JSON.parse(k); return { kind, category, total: v }; }).sort((a, b) => b.total - a.total);
  const inSum = rows.filter((r) => r.kind === 'in').reduce((a, r) => a + r.amount, 0);
  const outSum = rows.filter((r) => r.kind === 'out').reduce((a, r) => a + r.amount, 0);
  const allCats = db.prepare("SELECT DISTINCT category FROM biz_entries WHERE category != '' ORDER BY category").all().map((r) => r.category);
  return { month: m.ym, rows, in: inSum, out: outSum, balance: inSum - outSum, categories, series: series(12), allCategories: allCats, ...lists() };
}

function tasksList() {
  const rows = get().prepare("SELECT * FROM biz_tasks ORDER BY CASE status WHEN 'doing' THEN 0 WHEN 'todo' THEN 1 ELSE 2 END, CASE priority WHEN 'alta' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date, id DESC").all();
  const deals = get().prepare("SELECT id, title FROM biz_deals WHERE status != 'cancelado' ORDER BY created_at DESC").all();
  return { rows: rows.filter((t) => t.status !== 'done' || (t.done_at && t.done_at > Date.now() - 30 * DAY)), doneOld: rows.filter((t) => t.status === 'done' && !(t.done_at && t.done_at > Date.now() - 30 * DAY)).length, deals, ...lists() };
}

function projectsList() {
  const db = get();
  const m = monthRange();
  return {
    rows: db.prepare('SELECT * FROM biz_projects ORDER BY archived, name COLLATE NOCASE').all().map((p) => ({
      ...p,
      clients: db.prepare('SELECT COUNT(*) AS c FROM biz_clients WHERE project_id = ?').get(p.id).c,
      dealsOpen: db.prepare("SELECT COUNT(*) AS c FROM biz_deals WHERE project_id = ? AND status IN ('andamento','proposta')").get(p.id).c,
      tasksOpen: db.prepare("SELECT COUNT(*) AS c FROM biz_tasks WHERE project_id = ? AND status != 'done'").get(p.id).c,
      monthIn: db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM biz_entries WHERE project_id = ? AND kind = 'in' AND date >= ? AND date < ?").get(p.id, m.start, m.end).s,
      totalIn: db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM biz_entries WHERE project_id = ? AND kind = 'in'").get(p.id).s,
      totalOut: db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM biz_entries WHERE project_id = ? AND kind = 'out'").get(p.id).s,
    })),
  };
}

/** Planilha do mês (abre no Excel). */
function csv(ym) {
  const f = finance(ym);
  const names = (list, id) => list.find((x) => x.id === id)?.name || '';
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Data', 'Tipo', 'Valor', 'Categoria', 'Descrição', 'Projeto', 'Cliente'].join(';')];
  for (const r of f.rows) {
    lines.push([DateTime.fromMillis(r.date, { zone: ZONE }).toFormat('dd/MM/yyyy'), r.kind === 'in' ? 'Entrada' : 'Saída', (r.amount / 100).toFixed(2).replace('.', ','),
      r.category, r.description, names(f.projects, r.project_id), names(f.clients, r.client_id)].map(cell).join(';'));
  }
  lines.push('', ['Entradas', (f.in / 100).toFixed(2).replace('.', ',')].map(cell).join(';'), ['Saídas', (f.out / 100).toFixed(2).replace('.', ',')].map(cell).join(';'), ['Saldo', (f.balance / 100).toFixed(2).replace('.', ',')].map(cell).join(';'));
  return { filename: `financeiro-${f.month}.csv`, csv: `\uFEFF${lines.join('\r\n')}` };
}

module.exports = { create, update, remove, find, pay, unpay, overview, dealsList, clientsList, finance, tasksList, projectsList, csv, BizError, TABLE };
