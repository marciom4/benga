'use strict';

const { DateTime } = require('luxon');
const repo = require('../database/repositories/store');
const store = require('../systems/store');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { rangeOf } = require('./salesController');
const { HttpError, pagination, paged, str } = require('../utils/httpError');

const tzOf = (guildId) => settings.get(guildId, 'general').timezone || 'America/Sao_Paulo';

function overview(req, res) {
  const g = req.guild.id;
  const cfg = settings.get(g, 'store');
  const tz = tzOf(g);
  const now = DateTime.now().setZone(tz);
  const { since, until } = rangeOf(g, req.query);
  const channel = cfg.panelChannel ? req.guild.channels.cache.get(cfg.panelChannel) : null;
  const start = DateTime.fromMillis(Math.max(since, now.minus({ days: 91 }).startOf('day').toMillis()), { zone: tz }).startOf('day');
  const days = new Map();
  for (let d = start; d <= now; d = d.plus({ days: 1 })) days.set(d.toISODate(), { date: d.toISODate(), revenue: 0, count: 0 });
  for (const r of repo.paidSince(g, start.toMillis())) {
    if (until && r.at >= until) continue;
    const d = days.get(DateTime.fromMillis(r.at, { zone: tz }).toISODate());
    if (d) { d.revenue = Math.round((d.revenue + r.total) * 100) / 100; d.count += 1; }
  }
  res.json({
    currency: cfg.currency,
    pendingNow: repo.pendingNow(g),
    cards: {
      today: repo.summary(g, now.startOf('day').toMillis()),
      week: repo.summary(g, now.startOf('week').toMillis()),
      month: repo.summary(g, now.startOf('month').toMillis()),
      range: repo.summary(g, since, until),
    },
    series: [...days.values()],
    products: repo.byProduct(g, since),
    customers: repo.byCustomer(g, since),
    staff: repo.byStaff(g, since),
    stock: cfg.products.map((p) => ({ name: p.name, emoji: p.emoji, stock: p.stock, enabled: p.enabled, price: p.price })),
    problems: store.problems(req.guild, cfg),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? `https://discord.com/channels/${g}/${channel.id}/${cfg.panelMessageId}` : null,
  });
}

function filtersOf(req) {
  const { since, until } = rangeOf(req.guild.id, req.query);
  return { status: ['pending', 'paid', 'delivered', 'cancelled'].includes(req.query.status) ? req.query.status : undefined, search: str(req.query.search), since, until };
}

function list(req, res) {
  const p = pagination(req.query);
  res.json(paged(repo.list(req.guild.id, filtersOf(req), p), p));
}

const csvCell = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const STATUS_TXT = { pending: 'Aguardando pagamento', paid: 'Pago', delivered: 'Entregue', cancelled: 'Cancelado' };

function exportCsv(req, res) {
  const tz = tzOf(req.guild.id);
  const d = (ms) => (ms ? DateTime.fromMillis(ms, { zone: tz }).toFormat('dd/MM/yyyy HH:mm') : '');
  const num = (n) => Number(n || 0).toFixed(2).replace('.', ',');
  const rows = repo.all(req.guild.id, filtersOf(req));
  const head = ['Pedido', 'Data', 'Cliente', 'ID do cliente', 'Produto', 'Quantidade', 'Preço unitário', 'Total', 'Situação', 'Pago em', 'Atendente', 'Comprovante'];
  const lines = rows.map((r) => [r.id, d(r.created_at), r.user_tag, r.user_id, r.product, r.quantity, num(r.unit_price), num(r.total), STATUS_TXT[r.status], d(r.paid_at), r.handled_tag, r.proof_url].map(csvCell).join(';'));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="loja-${DateTime.now().setZone(tz).toFormat('yyyy-MM-dd')}.csv"`);
  res.send(`﻿${[head.join(';'), ...lines].join('\r\n')}`);
}

async function decide(req, res) {
  const status = req.body?.status;
  if (!['paid', 'delivered', 'cancelled'].includes(status)) throw new HttpError(400, 'Situação inválida.');
  let o;
  try { o = await store.decide(req.guild, Number(req.params.orderId), status, { id: req.actor.id, tag: `${req.actor.tag} (painel)` }); } catch (err) { throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `store.${status}`, module: 'store', key: `#${o.id}` });
  res.json(o);
}

async function publish(req, res) {
  let msg;
  try { msg = await store.publishPanel(req.guild); } catch (err) { if (err.name === 'DiscordAPIError') throw err; throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'store.publish', module: 'store' });
  res.json({ ok: true, url: msg.url });
}

const mp = require('../services/mercadoPago');

function pixStatus(req, res) { res.json(mp.status(req.guild.id)); }

async function pixSave(req, res) {
  let st;
  try { st = await mp.saveToken(req.guild.id, req.body?.token); } catch (err) { throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'store.pix.connect', module: 'store', key: st.account || '' });
  res.json(st);
}

function pixRemove(req, res) {
  mp.removeToken(req.guild.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'store.pix.disconnect', module: 'store' });
  res.json(mp.status(req.guild.id));
}

module.exports = { overview, list, exportCsv, decide, publish, pixStatus, pixSave, pixRemove };
