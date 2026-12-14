'use strict';

const settings = require('../services/settingsService');
const logger = require('../utils/logger')('contadores');

/**
 * Canais contadores: o nome do canal mostra números do servidor (ex.: "👥 Membros: 1.234").
 * O Discord só deixa renomear um canal 2 vezes a cada 10 minutos, por isso a atualização é lenta.
 */
const VARIABLES = {
  members: 'Total de membros',
  humans: 'Pessoas (sem bots)',
  bots: 'Bots',
  voice: 'Pessoas em call agora',
  boosts: 'Impulsos (boosts)',
  channels: 'Canais',
  roles: 'Cargos',
};
const lastRename = new Map(); // channelId → timestamp
const fetchedMembers = new Set();

const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');

async function values(guild) {
  if (!fetchedMembers.has(guild.id) && guild.members.cache.size < guild.memberCount) {
    fetchedMembers.add(guild.id);
    await guild.members.fetch().catch(() => null);
  }
  const bots = guild.members.cache.filter((m) => m.user.bot).size;
  return {
    members: guild.memberCount,
    humans: Math.max(0, guild.memberCount - bots),
    bots,
    voice: guild.voiceStates.cache.filter((v) => v.channelId && !v.member?.user.bot).size,
    boosts: guild.premiumSubscriptionCount || 0,
    channels: guild.channels.cache.size,
    roles: Math.max(0, guild.roles.cache.size - 1),
  };
}

function render(template, vals) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vals ? fmt(vals[k]) : m)).slice(0, 100);
}

async function updateGuild(guild, { force = false } = {}) {
  if (!settings.isEnabled(guild.id, 'counters')) return [];
  const { items } = settings.get(guild.id, 'counters');
  if (!items.length) return [];
  const vals = await values(guild);
  const results = [];
  for (const item of items) {
    const channel = guild.channels.cache.get(item.channelId);
    const name = render(item.template, vals);
    if (!channel) { results.push({ channelId: item.channelId, name, status: 'missing' }); continue; }
    if (channel.name === name) { results.push({ channelId: item.channelId, name, status: 'same' }); continue; }
    if (!force && Date.now() - (lastRename.get(channel.id) || 0) < 5 * 60_000) { results.push({ channelId: item.channelId, name, status: 'waiting' }); continue; }
    lastRename.set(channel.id, Date.now());
    const ok = await channel.setName(name, 'Canal contador').then(() => true).catch((err) => { logger.warn(`Contador ${channel.id}: ${err.message}`); return false; });
    results.push({ channelId: item.channelId, name, status: ok ? 'updated' : 'failed' });
  }
  return results;
}

async function tick(guilds) {
  for (const guild of guilds) await updateGuild(guild).catch((err) => logger.warn(err.message));
}

module.exports = { VARIABLES, values, render, updateGuild, tick };
