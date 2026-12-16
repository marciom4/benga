'use strict';

const { DateTime } = require('luxon');
const repo = require('../database/repositories/sales');
const sales = require('../systems/sales');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { HttpError, pagination, paged, str } = require('../utils/httpError');

const tzOf = (guildId) => settings.get(guildId, 'general').timezone || 'America/Sao_Paulo';

/** Intervalo pedido: today, week, month, 7d, 30d, 90d, all ou from/to (AAAA-MM-DD). */
function rangeOf(guildId, q) {
  const now = DateTime.now().setZone(tzOf(guildId));
  const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? DateTime.fromISO(v, { zone: tzOf(guildId) }) : null);
  const from = day(q.from);
  const to = day(q.to);
  if (from || to) return { since: from ? from.startOf('day').toMillis() : 0, until: to ? to.endOf('day').toMillis() + 1 : undefined };
  switch (q.range) {
    case 'today': return { since: now.startOf('day').toMillis() };
    case 'week': return { since: now.startOf('week').toMillis() };
    case 'month': return { since: now.startOf('month').toMillis() };
    case '7d': return { since: now.minus({ days: 6 }).startOf('day').toMillis() };
    case '90d': return { since: now.minus({ days: 89 }).startOf('day').toMillis() };
    case 'all': return { since: 0 };
    default: return { since: now.minus({ days: 29 }).startOf('day').toMillis() };
  }
}

function overview(req, res) {
  const g = req.guild.id;
  const cfg = settings.get(g, 'sales');
  const tz = tzOf(g);
  const now = DateTime.now().setZone(tz);
  const { since, until } = rangeOf(g, req.query);
  const channel = cfg.panelChannel ? req.guild.channels.cache.get(cfg.panelChannel) : null;
  // Gráfico por dia (até 92 dias).
  const start = DateTime.fromMillis(Math.max(since, now.minus({ days: 91 }).startOf('day').toMillis()), { zone: tz }).startOf('day');
  const days = new Map();
  for (let d = start; d <= now; d = d.plus({ days: 1 })) days.set(d.toISODate(), { date: d.toISODate(), revenue: 0, count: 0, items: 0 });
  for (const r of repo.rowsSince(g, start.toMillis())) {
    if (until && r.created_at >= until) continue;
    const k = DateTime.fromMillis(r.created_at, { zone: tz }).toISODate();
    const d = days.get(k);
    if (d) { d.revenue += r.total; d.count += 1; d.items += r.quantity; }
  }
  res.json({
    currency: cfg.currency,
    commissionPercent: cfg.commissionPercent,
    cards: {
      today: repo.summary(g, now.startOf('day').toMillis()),
      week: repo.summary(g, now.startOf('week').toMillis()),
      month: repo.summary(g, now.startOf('month').toMillis()),
      range: repo.summary(g, since, until),
    },
    series: [...days.values()],
    sellers: repo.bySeller(g, since),
    products: repo.byProduct(g, since),
    buyers: repo.byBuyer(g, since),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? `https://discord.com/channels/${g}/${channel.id}/${cfg.panelMessageId}` : null,
  });
}

function filtersOf(req) {
  const { since, until } = rangeOf(req.guild.id, req.query);
  return {
    status: ['done', 'cancelled'].includes(req.query.status) ? req.query.status : undefined,
    sellerId: /^\d{15,25}$/.test(req.query.seller || '') ? req.query.seller : undefined,
    item: str(req.query.item, 60),
    search: str(req.query.search),
    since, until,
  };
}

function list(req, res) {
  const p = pagination(req.query);
  res.json(paged(repo.list(req.guild.id, filtersOf(req), p), p));
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

function exportCsv(req, res) {
  const tz = tzOf(req.guild.id);
  const rows = repo.all(req.guild.id, filtersOf(req));
  const head = ['Venda', 'Data', 'Vendedor', 'ID do vendedor', 'Comprador', 'Produto', 'Quantidade', 'Preço unitário', 'Total', 'Comissão', 'Situação', 'Saiu do baú', 'Observação'];
  const lines = rows.map((r) => [r.id, DateTime.fromMillis(r.created_at, { zone: tz }).toFormat('dd/MM/yyyy HH:mm'), r.seller_tag, r.seller_id, r.buyer, r.item, r.quantity, r.unit_price, r.total, r.commission,
    r.status === 'done' ? 'Concluída' : 'Cancelada', r.from_chest ? 'Sim' : 'Não', r.note].map(csvCell).join(';'));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="vendas-${DateTime.now().setZone(tz).toFormat('yyyy-MM-dd')}.csv"`);
  res.send(`﻿${[head.join(';'), ...lines].join('\r\n')}`);
}

async function create(req, res) {
  const b = req.body || {};
  const item = String(b.item || '').trim().replace(/\s+/g, ' ');
  const quantity = Number(b.quantity);
  const total = b.total === '' || b.total === null || b.total === undefined ? NaN : Number(b.total);
  if (item.length < 2 || item.length > 60) throw new HttpError(400, 'Produto inválido.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100_000_000) throw new HttpError(400, 'Quantidade inválida.');
  if (b.total !== undefined && b.total !== '' && b.total !== null && (!Number.isFinite(total) || total < 0)) throw new HttpError(400, 'Valor inválido.');
  let seller = { id: req.actor.id, tag: `${req.actor.tag} (painel)` };
  if (/^\d{15,25}$/.test(b.sellerId || '')) {
    const m = await req.guild.members.fetch(b.sellerId).catch(() => null);
    if (!m) throw new HttpError(400, 'Vendedor não encontrado no servidor.');
    seller = { id: m.id, tag: m.user.username };
  }
  let sale;
  try {
    sale = await sales.register(req.guild, { item, quantity, total, buyer: str(b.buyer, 80) || null, note: str(b.note, 200) || null, seller });
  } catch (err) { throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'sales.create', module: 'sales', key: `#${sale.id}` });
  res.status(201).json(sale);
}

async function cancel(req, res) {
  let s;
  try { s = await sales.cancel(req.guild, Number(req.params.saleId), { id: req.actor.id, tag: `${req.actor.tag} (painel)` }); } catch (err) { throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'sales.cancel', module: 'sales', key: `#${s.id}` });
  res.json(s);
}

async function publish(req, res) {
  let msg;
  try { msg = await sales.publishPanel(req.guild); } catch (err) { if (err.name === 'DiscordAPIError') throw err; throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'sales.publish', module: 'sales' });
  res.json({ ok: true, url: msg.url });
}

module.exports = { overview, list, exportCsv, create, cancel, publish, rangeOf };
