'use strict';

const { ChannelType, OverwriteType } = require('discord.js');
const { backups: repo } = require('../database/repositories/community');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('backup');

/**
 * Backup do servidor: guarda cargos, categorias, canais e permissões.
 * A restauração só CRIA o que está faltando (nada é apagado), então serve para desfazer um ataque
 * em que apagaram canais e cargos.
 */
const VERSION = 1;
const MAX_PER_GUILD = 10;
const SUPPORTED = [ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildCategory, ChannelType.GuildAnnouncement, ChannelType.GuildStageVoice, ChannelType.GuildForum];

function snapshot(guild) {
  const roles = guild.roles.cache.filter((r) => !r.managed && r.id !== guild.id).sort((a, b) => b.position - a.position)
    .map((r) => ({ id: r.id, name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: r.permissions.bitfield.toString(), position: r.position }));
  const overwrites = (ch) => ch.permissionOverwrites.cache.map((o) => ({
    id: o.id, kind: o.type === OverwriteType.Role ? 'role' : 'member', roleName: o.type === OverwriteType.Role ? (o.id === guild.id ? '@everyone' : guild.roles.cache.get(o.id)?.name) : undefined,
    allow: o.allow.bitfield.toString(), deny: o.deny.bitfield.toString(),
  }));
  const channels = guild.channels.cache.filter((c) => SUPPORTED.includes(c.type)).sort((a, b) => a.rawPosition - b.rawPosition).map((c) => ({
    id: c.id, name: c.name, type: c.type, parentId: c.parentId || null, position: c.rawPosition, topic: c.topic || null, nsfw: !!c.nsfw,
    rateLimitPerUser: c.rateLimitPerUser || 0, bitrate: c.bitrate || null, userLimit: c.userLimit || 0, overwrites: overwrites(c),
  }));
  return {
    version: VERSION, createdAt: Date.now(),
    guild: { id: guild.id, name: guild.name, everyonePermissions: guild.roles.everyone.permissions.bitfield.toString(), verificationLevel: guild.verificationLevel, defaultMessageNotifications: guild.defaultMessageNotifications },
    roles, channels,
  };
}

function create(guild, name, actorTag) {
  if (repo.count(guild.id) >= MAX_PER_GUILD) throw new Error(`Limite de ${MAX_PER_GUILD} backups. Apague um antigo antes.`);
  const data = snapshot(guild);
  const id = repo.create(guild.id, (name || `Backup ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`).slice(0, 80), data, actorTag);
  return { id, roles: data.roles.length, channels: data.channels.length };
}

/** O que a restauração faria, sem mexer em nada. */
function plan(guild, data) {
  const roleByName = new Map(guild.roles.cache.map((r) => [r.name, r]));
  const missingRoles = data.roles.filter((r) => !guild.roles.cache.has(r.id) && !roleByName.has(r.name));
  const exists = (c) => guild.channels.cache.has(c.id) || guild.channels.cache.some((x) => x.name === c.name && x.type === c.type);
  const missingChannels = data.channels.filter((c) => !exists(c));
  return { missingRoles, missingChannels };
}

const running = new Set();

async function restore(guild, data, { onProgress = () => {} } = {}) {
  if (running.has(guild.id)) throw new Error('Já tem uma restauração em andamento neste servidor.');
  if (!data || data.version !== VERSION) throw new Error('Backup inválido.');
  running.add(guild.id);
  const report = { roles: 0, channels: 0, failed: [] };
  try {
    const { missingRoles, missingChannels } = plan(guild, data);
    const total = missingRoles.length + missingChannels.length;
    let done = 0;
    const step = (label) => { done++; onProgress({ done, total, label }); bus.realtime(guild.id, 'backup:progress', { done, total, label }); };
    const roleMap = new Map(); // id antigo → id novo/atual
    for (const r of data.roles) {
      const now = guild.roles.cache.get(r.id) || guild.roles.cache.find((x) => x.name === r.name);
      if (now) roleMap.set(r.id, now.id);
    }
    roleMap.set(data.guild.id, guild.id);
    // Cargos do mais baixo para o mais alto, para a ordem ficar parecida.
    for (const r of [...missingRoles].reverse()) {
      const created = await guild.roles.create({ name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: BigInt(r.permissions), reason: 'Restauração de backup' })
        .catch((err) => { report.failed.push(`Cargo ${r.name}: ${err.message}`); return null; });
      if (created) { roleMap.set(r.id, created.id); report.roles++; }
      step(`Cargo ${r.name}`);
    }
    const chanMap = new Map();
    for (const c of data.channels) {
      const now = guild.channels.cache.get(c.id) || guild.channels.cache.find((x) => x.name === c.name && x.type === c.type);
      if (now) chanMap.set(c.id, now.id);
    }
    const ow = (c) => c.overwrites.map((o) => {
      const id = o.kind === 'role' ? roleMap.get(o.id) : o.id;
      return id ? { id, type: o.kind === 'role' ? OverwriteType.Role : OverwriteType.Member, allow: BigInt(o.allow), deny: BigInt(o.deny) } : null;
    }).filter(Boolean);
    // Categorias primeiro, depois o resto.
    const ordered = [...missingChannels].sort((a, b) => (a.type === ChannelType.GuildCategory ? 0 : 1) - (b.type === ChannelType.GuildCategory ? 0 : 1) || a.position - b.position);
    for (const c of ordered) {
      const opts = { name: c.name, type: c.type, permissionOverwrites: ow(c), reason: 'Restauração de backup' };
      if (c.parentId && chanMap.get(c.parentId)) opts.parent = chanMap.get(c.parentId);
      if (c.topic) opts.topic = c.topic;
      if (c.nsfw) opts.nsfw = true;
      if (c.rateLimitPerUser) opts.rateLimitPerUser = c.rateLimitPerUser;
      if (c.userLimit) opts.userLimit = c.userLimit;
      if (c.bitrate && [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(c.type)) opts.bitrate = Math.min(c.bitrate, guild.maximumBitrate || 96000);
      let created = await guild.channels.create(opts).catch(() => null);
      if (!created && opts.type === ChannelType.GuildAnnouncement) created = await guild.channels.create({ ...opts, type: ChannelType.GuildText }).catch(() => null);
      if (created) { chanMap.set(c.id, created.id); report.channels++; } else report.failed.push(`Canal ${c.name}`);
      step(`Canal ${c.name}`);
    }
    bus.realtime(guild.id, 'backup:done', report);
    return report;
  } catch (err) {
    logger.error('Restauração falhou', err);
    throw err;
  } finally {
    running.delete(guild.id);
  }
}

module.exports = { snapshot, create, plan, restore, MAX_PER_GUILD, isRunning: (id) => running.has(id) };
