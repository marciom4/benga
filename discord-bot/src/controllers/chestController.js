'use strict';

const repo = require('../database/repositories/chest');
const chest = require('../systems/chest');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { HttpError, pagination, paged, str } = require('../utils/httpError');

const DAY = 86_400_000;
const sinceOf = (range) => ({ '1d': Date.now() - DAY, '7d': Date.now() - 7 * DAY, '30d': Date.now() - 30 * DAY }[range] || 0);

function overview(req, res) {
  const cfg = settings.get(req.guild.id, 'chest');
  const channel = cfg.panelChannel ? req.guild.channels.cache.get(cfg.panelChannel) : null;
  const items = repo.items(req.guild.id, { includeEmpty: true });
  res.json({
    items,
    totalUnits: items.reduce((n, i) => n + Math.max(0, i.quantity), 0),
    members: repo.byMember(req.guild.id, sinceOf(req.query.range || '7d')),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? `https://discord.com/channels/${req.guild.id}/${channel.id}/${cfg.panelMessageId}` : null,
  });
}

function moves(req, res) {
  const p = pagination(req.query);
  const type = ['in', 'out', 'adjust', 'sale', 'cancel'].includes(req.query.type) ? req.query.type : undefined;
  res.json(paged(repo.moves(req.guild.id, { type, search: str(req.query.search), since: sinceOf(req.query.range), ...p }), p));
}

const qtyOf = (v) => { const n = Number(v); if (!Number.isInteger(n) || Math.abs(n) > 100_000_000) throw new HttpError(400, 'Quantidade inválida.'); return n; };
const nameOf = (v) => { const n = String(v || '').trim().replace(/\s+/g, ' '); if (n.length < 2 || n.length > 60) throw new HttpError(400, 'Nome do produto inválido (2 a 60 letras).'); return n; };
const actorOf = (req) => ({ id: req.actor.id, tag: `${req.actor.tag} (painel)` });

/** Colocar, retirar ou corrigir o estoque pelo painel. */
async function move(req, res) {
  const { type } = req.body || {};
  if (!['in', 'out', 'adjust'].includes(type)) throw new HttpError(400, 'Tipo inválido.');
  const name = nameOf(req.body.name);
  const quantity = qtyOf(req.body.quantity);
  if (type !== 'adjust' && quantity < 1) throw new HttpError(400, 'A quantidade precisa ser maior que zero.');
  if (type === 'adjust' && quantity < 0) throw new HttpError(400, 'O estoque não pode ser negativo.');
  const note = str(req.body.note, 200) || null;
  const r = await chest.record(req.guild, { name, quantity, type, actor: actorOf(req), note, set: type === 'adjust' });
  if (!r.ok) throw new HttpError(400, `Não tem tudo isso no baú. Tem só ${r.balance}x ${r.name}.`);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `chest.${type}`, module: 'chest', key: r.name, newValue: String(r.balance) });
  res.json(r);
}

function rename(req, res) {
  const from = nameOf(req.body?.from);
  const to = nameOf(req.body?.to);
  if (!repo.rename(req.guild.id, from, to)) throw new HttpError(404, 'Produto não encontrado.');
  chest.refreshPanel(req.guild);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'chest.rename', module: 'chest', key: from, newValue: to });
  res.json({ ok: true });
}

function remove(req, res) {
  const name = nameOf(req.body?.name);
  const item = repo.item(req.guild.id, name);
  if (!item) throw new HttpError(404, 'Produto não encontrado.');
  if (item.quantity !== 0) throw new HttpError(400, 'Zere o estoque antes de apagar o produto (use "Corrigir estoque").');
  repo.remove(req.guild.id, name);
  chest.refreshPanel(req.guild);
  res.json({ ok: true });
}

async function publish(req, res) {
  let msg;
  try { msg = await chest.publishPanel(req.guild); } catch (err) { if (err.name === 'DiscordAPIError') throw err; throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'chest.publish', module: 'chest' });
  res.json({ ok: true, url: msg.url });
}

module.exports = { overview, moves, move, rename, remove, publish };
