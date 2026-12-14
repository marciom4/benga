'use strict';

const crypto = require('node:crypto');
const settings = require('../services/settingsService');
const { levels: repo } = require('../database/repositories/levels');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('niveis');

/**
 * Níveis e XP: XP por mensagem (com intervalo) e por minuto em call, cargos de recompensa,
 * multiplicador por cargo e aviso de subida de nível.
 * Curva: para ir do nível n ao n+1 são precisos 5n² + 50n + 100 XP.
 */

const xpForNext = (level) => 5 * level * level + 50 * level + 100;

/** XP total acumulado para chegar ao início de um nível. */
function totalXpFor(level) {
  let total = 0;
  for (let l = 0; l < level; l++) total += xpForNext(l);
  return total;
}

/** Nível atual e progresso a partir do XP total. */
function levelInfo(xp) {
  let level = 0;
  let rest = Math.max(0, xp);
  while (rest >= xpForNext(level) && level < 1000) { rest -= xpForNext(level); level++; }
  return { level, current: rest, needed: xpForNext(level), total: xp };
}

function multiplierOf(member, cfg) {
  let m = 1;
  for (const { roleId, multiplier } of cfg.multipliers) if (member.roles.cache.has(roleId)) m = Math.max(m, multiplier);
  return m;
}

function ignored(member, channel, cfg) {
  if (cfg.ignoredRoles.some((r) => member.roles.cache.has(r))) return true;
  return !!channel && (cfg.ignoredChannels.includes(channel.id) || (channel.parentId && cfg.ignoredChannels.includes(channel.parentId)));
}

/** Dá os cargos de recompensa até o nível atual (e tira os anteriores se não acumular). */
async function syncRewards(member, level, cfg) {
  if (!cfg.rewards.length) return [];
  const earned = cfg.rewards.filter((r) => r.level <= level).sort((a, b) => a.level - b.level);
  const keep = cfg.stackRewards ? earned.map((r) => r.roleId) : earned.slice(-1).map((r) => r.roleId);
  const all = cfg.rewards.map((r) => r.roleId);
  const add = keep.filter((id) => !member.roles.cache.has(id) && member.guild.roles.cache.get(id)?.editable);
  const remove = cfg.stackRewards ? [] : all.filter((id) => !keep.includes(id) && member.roles.cache.has(id) && member.guild.roles.cache.get(id)?.editable);
  if (add.length) await member.roles.add(add, `Níveis: chegou ao nível ${level}`).catch((err) => logger.warn(`Cargo de nível: ${err.message}`));
  if (remove.length) await member.roles.remove(remove, 'Níveis: trocou de cargo de recompensa').catch(() => null);
  return add;
}

async function announce(member, level, channel, cfg, newRoles) {
  if (cfg.announce === 'off') return;
  const roles = newRoles.length ? `\nNovo cargo: ${newRoles.map((r) => `<@&${r}>`).join(', ')}` : '';
  const text = cfg.levelUpMessage.replaceAll('{user}', `<@${member.id}>`).replaceAll('{user.name}', member.displayName)
    .replaceAll('{level}', String(level)).replaceAll('{server}', member.guild.name) + roles;
  const payload = { content: text.slice(0, 2000), allowedMentions: { users: [member.id] } };
  if (cfg.announce === 'dm') return member.send({ content: text.replace(/<@&\d+>/g, '').slice(0, 2000) }).catch(() => null);
  const target = cfg.announce === 'channel' ? member.guild.channels.cache.get(cfg.announceChannel) : channel;
  if (target?.isTextBased()) await target.send(payload).catch(() => null);
}

/** Aplica XP a um membro e trata subida de nível. Devolve { leveledUp, level }. */
async function grant(member, amount, { channel = null, messages = 0, voice = 0, messageXpAt = null } = {}) {
  const cfg = settings.get(member.guild.id, 'levels');
  const row = repo.add(member.guild.id, member.id, { xp: amount, messages, voice, messageXpAt });
  const info = levelInfo(row.xp);
  if (info.level === row.level) return { leveledUp: false, level: info.level };
  repo.setLevel(member.guild.id, member.id, info.level);
  const up = info.level > row.level;
  const newRoles = await syncRewards(member, info.level, cfg);
  if (up) {
    await announce(member, info.level, channel, cfg, newRoles);
    bus.realtime(member.guild.id, 'level:up', { userId: member.id, level: info.level });
  }
  return { leveledUp: up, level: info.level };
}

/** XP por mensagem: uma vez a cada `cooldownSeconds`. */
async function onMessage(message) {
  const { guild, member } = message;
  if (!guild || !member || message.author.bot || !settings.isEnabled(guild.id, 'levels')) return;
  const cfg = settings.get(guild.id, 'levels');
  if (ignored(member, message.channel, cfg)) return;
  const row = repo.find(guild.id, member.id);
  const now = Date.now();
  if (row && now - row.last_message_xp_at < cfg.cooldownSeconds * 1000) {
    repo.add(guild.id, member.id, { messages: 1 });
    return;
  }
  const base = cfg.xpMin + crypto.randomInt(0, Math.max(1, cfg.xpMax - cfg.xpMin + 1));
  const amount = Math.round(base * multiplierOf(member, cfg));
  await grant(member, amount, { channel: message.channel, messages: 1, messageXpAt: now });
}

/** XP por minuto em call (chamado pelo sistema de voz a cada minuto). */
async function onVoiceMinute(member, channel) {
  if (!settings.isEnabled(member.guild.id, 'levels')) return;
  const cfg = settings.get(member.guild.id, 'levels');
  if (ignored(member, channel, cfg)) { repo.add(member.guild.id, member.id, { voice: 1 }); return; }
  const amount = Math.round(cfg.voiceXpPerMinute * multiplierOf(member, cfg));
  await grant(member, amount, { voice: 1 });
}

/** Ajuste manual pela equipe: add | remove | set. */
async function adjust(member, mode, amount) {
  const row = repo.find(member.guild.id, member.id);
  const current = row?.xp || 0;
  const target = mode === 'set' ? amount : mode === 'remove' ? current - amount : current + amount;
  const delta = Math.max(0, target) - current;
  return grant(member, delta);
}

function profile(guildId, userId) {
  const row = repo.find(guildId, userId);
  const info = levelInfo(row?.xp || 0);
  return { ...info, messages: row?.messages || 0, voiceMinutes: row?.voice_minutes || 0, rank: row ? repo.rank(guildId, userId) : null };
}

const bar = (current, needed, size = 14) => {
  const filled = Math.round((current / needed) * size);
  return `${'█'.repeat(filled)}${'░'.repeat(size - filled)}`;
};

module.exports = { onMessage, onVoiceMinute, grant, adjust, profile, levelInfo, xpForNext, totalXpFor, syncRewards, bar };
