'use strict';

const { ChannelType, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const { tempVoice: repo } = require('../database/repositories/voiceInvites');
const logger = require('../utils/logger')('calls');

/**
 * Calls temporárias: quem entra num canal "➕ Criar sala" ganha uma call própria,
 * apagada quando fica vazia.
 */
const cooldown = new Map(); // `${guildId}:${userId}` → timestamp
const OWNER_FLAGS = { ManageChannels: true, MoveMembers: true, MuteMembers: true, Connect: true, ViewChannel: true };
const OWNER_PERMS = Object.keys(OWNER_FLAGS).map((k) => PermissionFlagsBits[k]);

function nameFor(cfg, member) {
  return cfg.nameTemplate.replaceAll('{user}', member.displayName).replaceAll('{user.name}', member.user.username).slice(0, 100) || `Sala de ${member.displayName}`.slice(0, 100);
}

async function createFor(member, hub, cfg) {
  const { guild } = member;
  // Já tem uma sala? Leva de volta para ela.
  const existing = repo.ofGuild(guild.id).find((r) => r.owner_id === member.id && guild.channels.cache.has(r.channel_id));
  if (existing) return member.voice.setChannel(existing.channel_id).catch(() => null);
  const key = `${guild.id}:${member.id}`;
  if (Date.now() - (cooldown.get(key) || 0) < 10_000) return member.voice.disconnect('Calls temporárias: espere alguns segundos').catch(() => null);
  cooldown.set(key, Date.now());

  const parent = (cfg.category && guild.channels.cache.get(cfg.category)) || hub.parent || null;
  const channel = await guild.channels.create({
    name: nameFor(cfg, member),
    type: ChannelType.GuildVoice,
    parent: parent?.id,
    userLimit: cfg.userLimit || undefined,
    bitrate: hub.bitrate,
    permissionOverwrites: [
      ...(parent ? parent.permissionOverwrites.cache.map((o) => ({ id: o.id, type: o.type, allow: o.allow, deny: o.deny })) : []),
      ...(cfg.ownerManage ? [{ id: member.id, allow: OWNER_PERMS }] : []),
    ],
    reason: `Call temporária de ${member.user.username}`,
  }).catch((err) => { logger.warn(`Não consegui criar a call: ${err.message}`); return null; });
  if (!channel) return null;
  repo.add(guild.id, channel.id, member.id);
  const moved = await member.voice.setChannel(channel).catch(() => null);
  if (!moved) await removeIfEmpty(guild, channel.id);
  return channel;
}

async function removeIfEmpty(guild, channelId) {
  const record = repo.find(channelId);
  if (!record) return;
  const channel = guild.channels.cache.get(channelId);
  if (!channel) { repo.remove(channelId); return; }
  const humans = channel.members.filter((m) => !m.user.bot);
  if (humans.size) {
    // O dono saiu: passa a sala para quem ficou.
    if (!humans.has(record.owner_id)) {
      const next = humans.first();
      repo.setOwner(channelId, next.id);
      if (settings.get(guild.id, 'tempVoice').ownerManage) {
        await channel.permissionOverwrites.delete(record.owner_id).catch(() => null);
        await channel.permissionOverwrites.edit(next.id, OWNER_FLAGS).catch(() => null);
      }
    }
    return;
  }
  repo.remove(channelId);
  await channel.delete('Call temporária vazia').catch((err) => logger.warn(`Não consegui apagar a call: ${err.message}`));
}

async function onVoiceState(oldState, newState) {
  const guild = newState.guild || oldState.guild;
  if (oldState.channelId && oldState.channelId !== newState.channelId) await removeIfEmpty(guild, oldState.channelId);
  if (!newState.channelId || newState.channelId === oldState.channelId || !newState.member || newState.member.user.bot) return;
  if (!settings.isEnabled(guild.id, 'tempVoice')) return;
  const cfg = settings.get(guild.id, 'tempVoice');
  if (!cfg.hubChannels.includes(newState.channelId)) return;
  await createFor(newState.member, newState.channel, cfg);
}

/** Apaga salas que ficaram vazias enquanto o bot estava fora. */
async function sweep(guilds) {
  for (const guild of guilds) {
    for (const r of repo.ofGuild(guild.id)) await removeIfEmpty(guild, r.channel_id);
  }
}

function ownerOf(channelId) {
  return repo.find(channelId)?.owner_id || null;
}

module.exports = { onVoiceState, sweep, ownerOf, removeIfEmpty, _repo: repo };
