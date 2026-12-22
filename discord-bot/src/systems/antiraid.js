'use strict';

const { PermissionFlagsBits, ChannelType } = require('discord.js');
const settings = require('../services/settingsService');
const { alert, punish, ACTION_LABEL } = require('./protection');
const logger = require('../utils/logger')('antiraid');

/**
 * Anti-raid: detecta muita gente entrando de uma vez e liga o "modo raid" por alguns minutos.
 * Também barra contas novas demais e contas sem foto, se configurado.
 */

const joins = new Map(); // guildId → [timestamps]
const raids = new Map(); // guildId → { until, startedAt, joined, lockedChannels: [] }

const DAY = 86_400_000;

function status(guildId) {
  const r = raids.get(guildId);
  if (!r || r.until < Date.now()) return { active: false };
  return { active: true, until: r.until, startedAt: r.startedAt, caught: r.caught };
}

async function lockChannels(guild) {
  const everyone = guild.roles.everyone;
  const locked = [];
  for (const ch of guild.channels.cache.values()) {
    if (![ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum].includes(ch.type)) continue;
    if (!ch.permissionsFor(everyone)?.has(PermissionFlagsBits.SendMessages)) continue;
    const ok = await ch.permissionOverwrites.edit(everyone, { SendMessages: false, SendMessagesInThreads: false, CreatePublicThreads: false }, { reason: 'Anti-raid: modo raid' }).then(() => true).catch(() => false);
    if (ok) locked.push(ch.id);
  }
  return locked;
}

async function unlockChannels(guild, ids) {
  const everyone = guild.roles.everyone;
  for (const id of ids) {
    const ch = guild.channels.cache.get(id);
    if (ch) await ch.permissionOverwrites.edit(everyone, { SendMessages: null, SendMessagesInThreads: null, CreatePublicThreads: null }, { reason: 'Anti-raid: fim do modo raid' }).catch(() => null);
  }
}

async function startRaid(guild, cfg, count) {
  const until = Date.now() + cfg.raidMinutes * 60_000;
  const raid = { until, startedAt: Date.now(), caught: 0, lockedChannels: [] };
  raids.set(guild.id, raid);
  if (cfg.lockChannels) raid.lockedChannels = await lockChannels(guild);
  await alert(guild, {
    channelId: cfg.alertChannel,
    roles: cfg.alertRoles,
    title: '🚨 Modo raid ligado',
    description: `${count} pessoas entraram em menos de ${cfg.joinSeconds} segundos. Por ${cfg.raidMinutes} minuto(s), quem entrar recebe: **${ACTION_LABEL[cfg.raidAction]}**.${raid.lockedChannels.length ? `\n${raid.lockedChannels.length} canais foram trancados e voltam ao normal no fim.` : ''}\nPara desligar antes, use o painel (Proteção).`,
    data: { raid: true, count },
  });
}

async function stopRaid(guild, by = null) {
  const raid = raids.get(guild.id);
  if (!raid) return false;
  raids.delete(guild.id);
  await unlockChannels(guild, raid.lockedChannels);
  const cfg = settings.get(guild.id, 'antiraid');
  await alert(guild, {
    channelId: cfg.alertChannel,
    title: '✅ Modo raid desligado',
    description: `${by ? `Desligado por ${by}. ` : 'Tempo encerrado. '}${raid.caught} pessoa(s) barradas durante o raid.`,
    color: 0x22c55e,
  });
  return true;
}

/** Chamado quando alguém entra. Devolve true se a pessoa foi barrada. */
async function onJoin(member) {
  const { guild } = member;
  if (member.user.bot || !settings.isEnabled(guild.id, 'antiraid')) return false;
  const cfg = settings.get(guild.id, 'antiraid');
  const now = Date.now();
  const list = (joins.get(guild.id) || []).filter((t) => t > now - cfg.joinSeconds * 1000);
  list.push(now);
  joins.set(guild.id, list);

  let raid = raids.get(guild.id);
  if (raid && raid.until < now) { await stopRaid(guild); raid = null; }
  if (!raid && list.length >= cfg.joinLimit) {
    await startRaid(guild, cfg, list.length);
    raid = raids.get(guild.id);
    // Quem entrou no pico também é tratado.
    if (cfg.raidAction !== 'none') {
      for (const m of guild.members.cache.filter((x) => !x.user.bot && x.joinedTimestamp >= now - cfg.joinSeconds * 1000 && x.id !== member.id).values()) {
        raid.caught++;
        await punish(guild, m.id, cfg.raidAction, 'Anti-raid: entrou durante um raid', { timeoutMs: cfg.raidMinutes * 60_000 });
      }
    }
  }
  if (raid && cfg.raidAction !== 'none') {
    raid.caught++;
    await punish(guild, member.id, cfg.raidAction, 'Anti-raid: entrou durante um raid', { timeoutMs: cfg.raidMinutes * 60_000 });
    return true;
  }

  const ageDays = (now - member.user.createdTimestamp) / DAY;
  if (cfg.minAccountAgeDays > 0 && ageDays < cfg.minAccountAgeDays) {
    await member.send(`Sua conta é nova demais para entrar em **${guild.name}** (mínimo: ${cfg.minAccountAgeDays} dia(s)). Tente de novo mais tarde.`).catch(() => null);
    await punish(guild, member.id, cfg.youngAccountAction, `Anti-raid: conta com ${Math.floor(ageDays)} dia(s) (mínimo ${cfg.minAccountAgeDays})`, { timeoutMs: 60 * 60_000 });
    await alert(guild, { title: 'Conta nova barrada', description: `<@${member.id}> (${member.user.username}) tem ${Math.floor(ageDays)} dia(s) de conta.`, fields: [{ name: 'Ação', value: ACTION_LABEL[cfg.youngAccountAction] }], targetId: member.id, color: 0xf97316 });
    return true;
  }
  if (cfg.noAvatarAction !== 'none' && !member.user.avatar) {
    await punish(guild, member.id, cfg.noAvatarAction, 'Anti-raid: conta sem foto de perfil', { timeoutMs: 60 * 60_000 });
    await alert(guild, { title: 'Conta sem foto barrada', description: `<@${member.id}> (${member.user.username})`, fields: [{ name: 'Ação', value: ACTION_LABEL[cfg.noAvatarAction] }], targetId: member.id, color: 0xf97316 });
    return true;
  }
  return false;
}

/** Desliga raids vencidos (chamado pelo agendador). */
async function sweep(findGuild) {
  for (const [guildId, raid] of raids) {
    if (raid.until > Date.now()) continue;
    const guild = findGuild(guildId);
    if (guild) await stopRaid(guild).catch((err) => logger.warn(err.message));
    else raids.delete(guildId);
  }
}

/** Trancamento manual pelo painel: ninguém (fora a equipe) manda mensagem até destrancar. */
async function lockdown(guild, by) {
  const cfg = settings.get(guild.id, 'antiraid');
  if (cfg.lockdown) throw new Error('O servidor já está trancado.');
  const channels = await lockChannels(guild);
  settings.patchInternal(guild.id, 'antiraid', { lockdown: { at: Date.now(), by: String(by || '').slice(0, 100), channels } });
  await alert(guild, { channelId: cfg.alertChannel, roles: cfg.alertRoles, title: '🔒 Servidor trancado', description: `${channels.length} canal(is) trancados por ${by}. Ninguém fora da equipe consegue mandar mensagem até destrancar pelo painel.`, color: 0xf59e0b });
  return channels.length;
}

async function unlockdown(guild, by) {
  const cfg = settings.get(guild.id, 'antiraid');
  if (!cfg.lockdown) throw new Error('O servidor não está trancado.');
  await unlockChannels(guild, cfg.lockdown.channels || []);
  settings.patchInternal(guild.id, 'antiraid', { lockdown: null });
  await alert(guild, { channelId: cfg.alertChannel, title: '🔓 Servidor destrancado', description: `Destrancado por ${by}.`, color: 0x22c55e });
  return true;
}

module.exports = { lockdown, unlockdown, onJoin, status, stopRaid, startRaid, sweep };
