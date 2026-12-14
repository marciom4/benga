'use strict';

const { PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('voice-stay');

/**
 * Mantém o bot parado numa call, mutado e com o áudio desligado (self mute + self deaf).
 * O bot só manda a "atualização de estado de voz" pelo gateway: não abre conexão de áudio,
 * então não precisa de biblioteca de voz e não gasta banda.
 */

const joined = new Set(); // servidores onde o bot entrou por este módulo (para sair quando desligarem)
const lastSent = new Map(); // guildId -> horário do último pedido (evita repetir pedidos em sequência)
const RESEND_MS = 20_000;

function targetChannel(guild) {
  if (!settings.isEnabled(guild.id, 'voiceStay')) return null;
  const { channel } = settings.get(guild.id, 'voiceStay');
  const ch = channel ? guild.channels.cache.get(channel) : null;
  return ch?.isVoiceBased() ? ch : null;
}

/** Por que o bot não consegue entrar nesta call, ou null. */
function problemFor(guild, channel) {
  const me = guild.members.me;
  if (!me) return 'o bot ainda não carregou este servidor';
  const perms = channel.permissionsFor(me);
  if (!perms?.has(PermissionFlagsBits.ViewChannel)) return 'o bot não consegue ver esta call';
  if (!perms.has(PermissionFlagsBits.Connect)) return 'o bot não tem a permissão "Conectar" nesta call';
  const limit = channel.userLimit || 0;
  if (limit && channel.members.size >= limit && !channel.members.has(me.id) && !perms.has(PermissionFlagsBits.MoveMembers)) {
    return 'a call está cheia (dê ao bot a permissão "Mover membros" para ele entrar mesmo assim)';
  }
  return null;
}

function sendState(guild, channelId) {
  guild.shard.send({ op: 4, d: { guild_id: guild.id, channel_id: channelId, self_mute: true, self_deaf: true } });
  lastSent.set(guild.id, Date.now());
}

/**
 * Coloca o bot na call configurada (ou tira, se o módulo foi desligado).
 * @returns {{ state: 'off'|'connected'|'joining'|'left'|'error', channelId?: string, problem?: string }}
 */
function ensure(guild, { force = false } = {}) {
  if (!guild?.available) return { state: 'error', problem: 'servidor indisponível' };
  const me = guild.members.me;
  const current = me?.voice;
  const channel = targetChannel(guild);

  if (!channel) {
    if (joined.has(guild.id) && current?.channelId) {
      sendState(guild, null);
      joined.delete(guild.id);
      return { state: 'left' };
    }
    joined.delete(guild.id);
    return { state: 'off' };
  }

  if (current?.channelId === channel.id && current.selfMute && current.selfDeaf) {
    joined.add(guild.id);
    return { state: 'connected', channelId: channel.id };
  }
  const problem = problemFor(guild, channel);
  if (problem) return { state: 'error', channelId: channel.id, problem };
  if (!force && Date.now() - (lastSent.get(guild.id) || 0) < RESEND_MS) return { state: 'joining', channelId: channel.id };
  try {
    sendState(guild, channel.id);
    joined.add(guild.id);
    return { state: 'joining', channelId: channel.id };
  } catch (err) {
    logger.warn(`Não consegui entrar na call em ${guild.name}: ${err.message}`);
    return { state: 'error', channelId: channel.id, problem: err.message };
  }
}

/** Estado atual, para o painel. */
function status(guild) {
  const channel = targetChannel(guild);
  const current = guild.members.me?.voice;
  const inChannel = current?.channelId || null;
  return {
    enabled: settings.isEnabled(guild.id, 'voiceStay'),
    channelId: channel?.id || settings.get(guild.id, 'voiceStay').channel || null,
    connectedTo: inChannel,
    connectedName: inChannel ? guild.channels.cache.get(inChannel)?.name || null : null,
    muted: !!current?.selfMute,
    deafened: !!current?.selfDeaf,
    ok: !!channel && inChannel === channel.id,
    problem: channel ? problemFor(guild, channel) : null,
  };
}

/** Chamado quando o estado de voz do próprio bot muda (alguém o tirou ou moveu da call). */
function onOwnVoiceState(oldState, newState) {
  const guild = newState.guild;
  if (newState.id !== guild.members.me?.id) return;
  const channel = targetChannel(guild);
  if (!channel) return;
  if (newState.channelId === channel.id && newState.selfMute && newState.selfDeaf) return;
  // Volta para a call configurada depois de alguns segundos (dá tempo de quem mexeu ver o que aconteceu).
  setTimeout(() => ensure(guild, { force: true }), 5_000).unref();
}

/** Confere todos os servidores (ao ligar o bot e de tempos em tempos). */
function sweep(guilds) {
  for (const g of guilds) ensure(g);
}

bus.on('settings:updated', ({ guildId, module }) => {
  if (module !== 'voiceStay' && module !== 'modules') return;
  const guild = require('../bot/registry').findGuild(guildId);
  if (guild) ensure(guild, { force: true });
});

module.exports = { ensure, status, sweep, onOwnVoiceState, problemFor };
