'use strict';

const { mention, mentionWithTag, isUserId } = require('../utils/mention');

const fs = require('node:fs');
const repo = require('../database/repositories/tickets');
const tickets = require('../systems/tickets');
const audit = require('../services/auditService');
const bus = require('../services/eventBus');
const schemas = require('../validators/schemas');
const { resolveTranscriptPath } = require('../utils/transcript');
const { HttpError, validate, pagination, paged, str } = require('../utils/httpError');
const { MAX } = require('../config/constants');

const id = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'ID inválido.');
  return n;
};

function list(req, res) {
  const p = pagination(req.query);
  const status = ['open', 'closed'].includes(req.query.status) ? req.query.status : undefined;
  res.json(paged(repo.tickets.list(req.guild.id, { status, search: str(req.query.search), userId: /^\d+$/.test(req.query.user || '') ? req.query.user : undefined, ...p }), p));
}

function stats(req, res) {
  res.json(repo.tickets.stats(req.guild.id));
}

function get(req, res) {
  const ticket = repo.tickets.find(id(req.params.ticketId));
  if (!ticket || ticket.guild_id !== req.guild.id) throw new HttpError(404, 'Ticket não encontrado.');
  res.json(ticket);
}

function transcript(req, res) {
  const ticket = repo.tickets.find(id(req.params.ticketId));
  if (!ticket || ticket.guild_id !== req.guild.id) throw new HttpError(404, 'Ticket não encontrado.');
  const file = resolveTranscriptPath(ticket.transcript_file);
  if (!file) throw new HttpError(404, 'Transcript indisponível para este ticket.');
  // Transcripts are user generated HTML: serve them sandboxed with a strict CSP.
  res.set('Content-Security-Policy', "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; sandbox");
  res.set('X-Content-Type-Options', 'nosniff');
  if (req.query.download) res.attachment(`transcript-${ticket.number}.html`);
  res.type('html').send(fs.readFileSync(file, 'utf8'));
}

async function close(req, res) {
  const ticket = repo.tickets.find(id(req.params.ticketId));
  if (!ticket || ticket.guild_id !== req.guild.id) throw new HttpError(404, 'Ticket não encontrado.');
  if (ticket.status !== 'open') throw new HttpError(400, 'Este ticket já está fechado.');
  const reason = str(req.body?.reason, 500) || 'Fechado pelo painel';
  // Login com senha (dono/cliente) não tem usuário do Discord: fecha em nome do painel.
  const user = isUserId(req.actor.id) ? await req.app.get('client').users.fetch(req.actor.id) : { id: req.actor.id, username: req.actor.tag, tag: req.actor.tag };
  const channel = ticket.channel_id && req.guild.channels.cache.get(ticket.channel_id);
  if (channel) await channel.send({ content: `🔒 Ticket fechado pelo painel por ${mention(req.actor)}. Motivo: ${reason}`, allowedMentions: { parse: [] } }).catch(() => null);
  const closed = await tickets.closeTicket(req.guild, ticket, user, `${reason} (via painel)`);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticket.close', module: 'tickets', key: `#${ticket.number}`, newValue: reason });
  res.json(closed);
}

// ───────────── Panels & categories ─────────────

function panels(req, res) {
  res.json(repo.panels.list(req.guild.id).map((p) => ({ ...p, categories: repo.categories.listByPanel(p.id) })));
}

function createPanel(req, res) {
  const data = validate(schemas.ticketPanel, req.body);
  const panel = repo.panels.create(req.guild.id, data);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticketPanel.create', module: 'tickets', key: panel.name, newValue: data });
  res.status(201).json({ ...panel, categories: [] });
}

function updatePanel(req, res) {
  const panelId = id(req.params.panelId);
  const before = repo.panels.find(req.guild.id, panelId);
  if (!before) throw new HttpError(404, 'Painel não encontrado.');
  const data = validate(schemas.ticketPanel, req.body);
  const panel = repo.panels.update(req.guild.id, panelId, data);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticketPanel.update', module: 'tickets', key: panel.name, oldValue: before, newValue: data });
  res.json({ ...panel, categories: repo.categories.listByPanel(panel.id) });
}

async function deletePanel(req, res) {
  const panel = repo.panels.find(req.guild.id, id(req.params.panelId));
  if (!panel) throw new HttpError(404, 'Painel não encontrado.');
  await tickets.deletePanelMessage(req.guild, panel);
  repo.panels.remove(req.guild.id, panel.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticketPanel.delete', module: 'tickets', key: panel.name, oldValue: panel });
  res.json({ ok: true });
}

async function publishPanel(req, res) {
  const panelId = id(req.params.panelId);
  let msg;
  try {
    msg = await tickets.publishPanel(req.guild, panelId);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticketPanel.publish', module: 'tickets', key: String(panelId) });
  res.json({ ok: true, messageId: msg.id, url: msg.url });
}

function createCategory(req, res) {
  const panel = repo.panels.find(req.guild.id, id(req.params.panelId));
  if (!panel) throw new HttpError(404, 'Painel não encontrado.');
  if (repo.categories.listByPanel(panel.id).length >= MAX.ticketCategoriesPerPanel) throw new HttpError(400, 'Limite de categorias por painel atingido.');
  const data = validate(schemas.ticketCategory, req.body);
  const category = repo.categories.create(req.guild.id, panel.id, data);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticketCategory.create', module: 'tickets', key: category.name, newValue: data });
  res.status(201).json(category);
}

function updateCategory(req, res) {
  const before = repo.categories.find(id(req.params.categoryId));
  if (!before || before.guild_id !== req.guild.id) throw new HttpError(404, 'Categoria não encontrada.');
  const data = validate(schemas.ticketCategory, req.body);
  const category = repo.categories.update(before.id, data);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticketCategory.update', module: 'tickets', key: category.name, oldValue: before, newValue: data });
  bus.realtime(req.guild.id, 'ticket:config', {});
  res.json(category);
}

function deleteCategory(req, res) {
  const category = repo.categories.find(id(req.params.categoryId));
  if (!category || category.guild_id !== req.guild.id) throw new HttpError(404, 'Categoria não encontrada.');
  repo.categories.remove(category.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'ticketCategory.delete', module: 'tickets', key: category.name, oldValue: category });
  res.json({ ok: true });
}

module.exports = {
  list, stats, get, transcript, close, panels, createPanel, updatePanel, deletePanel, publishPanel, createCategory, updateCategory, deleteCategory, id,
};
