'use strict';

const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate } = require('../utils/httpError');
const { customCommands, feeds, birthdays, economy, backups } = require('../database/repositories/community');
const custom = require('../systems/customCommands');
const feedSys = require('../systems/feeds');
const backupSys = require('../systems/backups');
const birthdaySys = require('../systems/birthdays');
const { id } = require('./ticketsController');

const MAX_COMMANDS = 100;
const MAX_FEEDS = 20;

function member(guild, userId) {
  const m = guild.members.cache.get(userId);
  return { user_id: userId, name: m?.displayName || null, username: m?.user.username || null, avatar: m?.user.displayAvatarURL({ size: 64 }) || null };
}
async function fetchMissing(guild, ids) {
  const missing = [...new Set(ids)].filter((x) => x && !guild.members.cache.has(x)).slice(0, 100);
  if (missing.length) await guild.members.fetch({ user: missing }).catch(() => null);
}

// ---- Comandos personalizados
function builtInNames() {
  const { commands } = require('../handlers/commandHandler');
  return new Set([...commands.keys(), ...commands.flatMap((c) => c.aliases || [])]);
}

function listCommands(req, res) {
  res.json({ rows: customCommands.list(req.guild.id), prefix: settings.get(req.guild.id, 'general').prefix });
}

function saveCommand(req, res) {
  const data = validate(schemas.customCommand, req.body);
  const g = req.guild.id;
  const before = data.id ? customCommands.find(g, data.id) : null;
  if (data.id && !before) throw new HttpError(404, 'Comando não encontrado.');
  if (!data.id && customCommands.count(g) >= MAX_COMMANDS) throw new HttpError(400, `Limite de ${MAX_COMMANDS} comandos por servidor.`);
  const names = [data.name, ...data.aliases];
  if (data.trigger === 'command') {
    const taken = names.find((n) => builtInNames().has(n));
    if (taken) throw new HttpError(400, `"${taken}" já é um comando do bot. Escolha outro nome.`);
  }
  const others = customCommands.list(g).filter((c) => c.id !== data.id);
  const dup = names.find((n) => others.some((c) => [c.name, ...c.aliases].includes(n)));
  if (dup) throw new HttpError(400, `Já existe um comando personalizado chamado "${dup}".`);
  const saved = customCommands.save(g, data, req.actor.id);
  custom.invalidate(g);
  audit.record({ guildId: g, actor: req.actor, action: data.id ? 'custom.update' : 'custom.create', module: 'customCommands', key: saved.name, oldValue: before || undefined, newValue: data });
  res.status(data.id ? 200 : 201).json(saved);
}

function deleteCommand(req, res) {
  const cmd = customCommands.find(req.guild.id, id(req.params.commandId));
  if (!cmd) throw new HttpError(404, 'Comando não encontrado.');
  customCommands.remove(req.guild.id, cmd.id);
  custom.invalidate(req.guild.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'custom.delete', module: 'customCommands', key: cmd.name });
  res.json({ ok: true });
}

// ---- Notificações
function listFeeds(req, res) {
  res.json({ rows: feeds.list(req.guild.id), twitchReady: feedSys.twitchEnabled(), defaults: feedSys.DEFAULTS });
}

async function saveFeed(req, res) {
  const data = validate(schemas.feed, req.body);
  const g = req.guild;
  const before = data.id ? feeds.find(g.id, data.id) : null;
  if (data.id && !before) throw new HttpError(404, 'Notificação não encontrada.');
  if (!data.id && feeds.count(g.id) >= MAX_FEEDS) throw new HttpError(400, `Limite de ${MAX_FEEDS} notificações por servidor.`);
  const channel = g.channels.cache.get(data.channel_id);
  if (!channel?.isTextBased()) throw new HttpError(400, 'Escolha um canal de texto.');
  let ready = data;
  if (!before || before.platform !== data.platform || before.target !== data.target) {
    try { ready = await feedSys.prepare(data); } catch (err) { throw new HttpError(400, err.message); }
  } else ready = { ...data, name: before.name };
  const saved = feeds.save(g.id, ready);
  audit.record({ guildId: g.id, actor: req.actor, action: data.id ? 'feed.update' : 'feed.create', module: 'notifications', key: `${saved.platform}:${saved.name || saved.target}` });
  res.status(data.id ? 200 : 201).json(saved);
}

function deleteFeed(req, res) {
  const f = feeds.find(req.guild.id, id(req.params.feedId));
  if (!f) throw new HttpError(404, 'Notificação não encontrada.');
  feeds.remove(req.guild.id, f.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'feed.delete', module: 'notifications', key: `${f.platform}:${f.name || f.target}` });
  res.json({ ok: true });
}

async function testFeed(req, res) {
  const f = feeds.find(req.guild.id, id(req.params.feedId));
  if (!f) throw new HttpError(404, 'Notificação não encontrada.');
  const vars = f.platform === 'youtube'
    ? { name: f.name || f.target, title: 'Título do vídeo (teste)', url: f.last_item ? `https://youtu.be/${f.last_item}` : 'https://youtube.com' }
    : { name: f.name || f.target, title: 'Título da live (teste)', game: 'Just Chatting', url: `https://twitch.tv/${f.target}`, viewers: 0 };
  try { await feedSys.post(req.guild, { ...f, message: `🧪 **Teste** · ${f.message || feedSys.DEFAULTS[f.platform]}`, mention_role: null }, vars); } catch (err) { throw new HttpError(400, err.message); }
  res.json({ ok: true });
}

// ---- Comunidade
async function birthdaysList(req, res) {
  const tz = settings.get(req.guild.id, 'general').timezone;
  const list = birthdaySys.upcoming(req.guild.id, tz, 500);
  await fetchMissing(req.guild, list.slice(0, 100).map((b) => b.user_id));
  res.json({ rows: list.map((b) => ({ ...member(req.guild, b.user_id), day: b.day, month: b.month, year: b.year })), total: list.length });
}

async function economyTop(req, res) {
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const { rows, total } = economy.top(req.guild.id, 25, offset);
  await fetchMissing(req.guild, rows.map((r) => r.user_id));
  res.json({ total, offset, rows: rows.map((r, i) => ({ position: offset + i + 1, ...member(req.guild, r.user_id), balance: r.balance })) });
}

function economyAdjust(req, res) {
  const { user_id: userId, mode } = req.body || {};
  const amount = Number(req.body?.amount);
  if (!/^\d{15,25}$/.test(String(userId))) throw new HttpError(400, 'Escolha o membro.');
  if (!['add', 'remove', 'set'].includes(mode) || !Number.isInteger(amount) || amount < 0 || amount > 1_000_000_000) throw new HttpError(400, 'Valor inválido.');
  if (mode === 'set') economy.set(req.guild.id, userId, amount);
  else economy.add(req.guild.id, userId, mode === 'add' ? amount : -amount);
  const { balance } = economy.get(req.guild.id, userId);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `economy.${mode}`, module: 'community', key: userId, newValue: amount });
  res.json({ balance });
}

function economyReset(req, res) {
  if (String(req.body?.confirm || '').trim() !== req.guild.name) throw new HttpError(400, 'Digite o nome exato do servidor para confirmar.');
  const removed = economy.reset(req.guild.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'economy.reset', module: 'community', key: 'all', newValue: removed });
  res.json({ removed });
}

// ---- Backups
function listBackups(req, res) {
  res.json({ rows: backups.list(req.guild.id), max: backupSys.MAX_PER_GUILD, running: backupSys.isRunning(req.guild.id) });
}

function createBackup(req, res) {
  let r;
  try { r = backupSys.create(req.guild, String(req.body?.name || '').trim(), req.actor.tag); } catch (err) { throw new HttpError(400, err.message); }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'backup.create', module: 'backups', key: `#${r.id}` });
  res.status(201).json(r);
}

function loadBackup(req) {
  const b = backups.find(req.guild.id, id(req.params.backupId));
  if (!b) throw new HttpError(404, 'Backup não encontrado.');
  return b;
}

function previewBackup(req, res) {
  const b = loadBackup(req);
  const { missingRoles, missingChannels } = backupSys.plan(req.guild, b.data);
  res.json({ roles: missingRoles.map((r) => r.name), channels: missingChannels.map((c) => ({ name: c.name, type: c.type })), totalRoles: b.data.roles.length, totalChannels: b.data.channels.length });
}

function restoreBackup(req, res) {
  const b = loadBackup(req);
  if (String(req.body?.confirm || '').trim() !== req.guild.name) throw new HttpError(400, 'Digite o nome exato do servidor para confirmar.');
  if (backupSys.isRunning(req.guild.id)) throw new HttpError(409, 'Já tem uma restauração em andamento.');
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'backup.restore', module: 'backups', key: `#${b.id}` });
  // Pode demorar minutos (limites do Discord): responde já e avisa o progresso em tempo real.
  backupSys.restore(req.guild, b.data).catch(() => null);
  res.status(202).json({ started: true });
}

function downloadBackup(req, res) {
  const b = loadBackup(req);
  res.setHeader('content-disposition', `attachment; filename="backup-${req.guild.id}-${b.id}.json"`);
  res.json(b.data);
}

function deleteBackup(req, res) {
  const b = loadBackup(req);
  backups.remove(req.guild.id, b.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'backup.delete', module: 'backups', key: `#${b.id}` });
  res.json({ ok: true });
}

module.exports = {
  listCommands, saveCommand, deleteCommand,
  listFeeds, saveFeed, deleteFeed, testFeed,
  birthdaysList, economyTop, economyAdjust, economyReset,
  listBackups, createBackup, previewBackup, restoreBackup, downloadBackup, deleteBackup,
};
