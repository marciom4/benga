'use strict';

const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { buildNickname, renameProblem } = require('./set');
const { nextRun, timezoneOf } = require('./autoMessages');
const { servers, links, actions } = require('../database/repositories/whitelist');
const logger = require('../utils/logger')('fivem');

/**
 * Integração com a cidade (FiveM). O script da cidade (resource "drn_bridge") fala com o bot por HTTP:
 *  - heartbeat: jogadores online, capacidade, nome do servidor;
 *  - identity:  ID e nome do personagem de cada jogador, ligados à conta do Discord;
 *  - check:     se a pessoa pode entrar (whitelist pelo cargo do Discord);
 *  - actions:   pedidos do bot para a cidade (ex.: liberar a whitelist de um ID aprovado).
 * Cada servidor do Discord tem uma chave secreta; sem ela nada é aceito.
 */

const ONLINE_MS = 150_000; // sem heartbeat por 2,5 min = offline
const SNOWFLAKE = /^\d{15,25}$/;
const lastEmbed = new Map(); // guildId -> hash do último embed enviado

// ───────────────────────────── Autenticação ─────────────────────────────

function checkToken(guildId, token) {
  const row = SNOWFLAKE.test(guildId || '') ? servers.find(guildId) : null;
  if (!row || typeof token !== 'string') return null;
  const a = Buffer.from(row.token);
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? row : null;
}

const cleanName = (v) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[`*_~|<>@#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48);
const cleanId = (v) => String(v ?? '').trim().replace(/[^\w-]/g, '').slice(0, 20);
const discordIdOf = (v) => {
  const id = String(v ?? '').replace(/^discord:/, '').trim();
  return SNOWFLAKE.test(id) ? id : null;
};

// ───────────────────────────── Jogadores ─────────────────────────────

function nicknameFor(cfg, { gameId, name }) {
  return buildNickname(cfg.nicknameFormat, { tag: '', name: name || 'Jogador', id: gameId });
}

/**
 * Liga o jogador à conta do Discord e, se configurado, troca o apelido para o formato da cidade.
 * @returns {Promise<{ discord: string, status: string, nickname?: string, problem?: string }>}
 */
async function applyIdentity(guild, cfg, player) {
  const discordId = discordIdOf(player.discord);
  const gameId = cleanId(player.id);
  const name = cleanName(player.name);
  if (!discordId || !gameId) return { discord: player.discord || null, status: 'invalid' };
  const { isNew } = links.upsert(guild.id, discordId, gameId, name);
  const member = guild.members.cache.get(discordId) || await guild.members.fetch(discordId).catch(() => null);
  if (!member) return { discord: discordId, status: 'not_in_discord' };

  const result = { discord: discordId, status: isNew ? 'linked' : 'updated' };
  if (isNew && cfg.linkedRoles.length) {
    const add = cfg.linkedRoles.filter((r) => guild.roles.cache.has(r) && !member.roles.cache.has(r));
    if (add.length) await member.roles.add(add, 'Entrou na cidade pela primeira vez').catch((e) => { result.problem = `cargos: ${e.message}`; });
  }
  if (cfg.rename && (cfg.renameMode === 'always' || isNew)) {
    const nick = nicknameFor(cfg, { gameId, name });
    if (member.nickname !== nick) {
      const problem = renameProblem(guild, member);
      if (problem) result.problem = problem;
      else {
        await member.setNickname(nick, `FiveM: ID ${gameId}`).then(() => { result.nickname = nick; })
          .catch((e) => { result.problem = e.message; });
      }
    }
  }
  if (isNew) {
    bus.realtime(guild.id, 'fivem:linked', { discord: discordId, gameId, name });
    await logs.log(guild, 'fivem', {
      title: 'Jogador entrou na cidade pela primeira vez', targetId: discordId,
      summary: `<@${discordId}> é o ID **${gameId}**${name ? ` (${name})` : ''} na cidade.`,
      fields: result.nickname ? [{ name: 'Novo apelido', value: result.nickname, inline: true }] : result.problem ? [{ name: '⚠️ Apelido não alterado', value: result.problem.slice(0, 1024) }] : [],
      data: { discordId, gameId },
    }).catch(() => null);
  }
  return result;
}

/** Pode entrar na cidade? (usado pelo script quando "exigir whitelist pelo Discord" está ligado) */
async function canJoin(guild, cfg, discordRaw) {
  if (!cfg.requireWhitelist) return { allowed: true };
  const discordId = discordIdOf(discordRaw);
  if (!discordId) return { allowed: false, message: 'Abra o Discord no computador antes de abrir o FiveM, para o servidor reconhecer sua conta.' };
  const member = guild.members.cache.get(discordId) || await guild.members.fetch(discordId).catch(() => null);
  if (!member) return { allowed: false, message: `Entre no nosso Discord (${guild.name}) e faça a whitelist.` };
  const roles = cfg.allowedRoles.length ? cfg.allowedRoles : settings.get(guild.id, 'whitelist').approvedRoles;
  if (!roles.length || roles.some((r) => member.roles.cache.has(r))) return { allowed: true, discord: discordId };
  return { allowed: false, message: cfg.deniedMessage };
}

// ───────────────────────────── API do script ─────────────────────────────

/** Atende um pedido do script da cidade. Lança { status, message } em erro. */
async function handleApi(guildId, action, body) {
  const row = checkToken(guildId, body?.token);
  if (!row) throw Object.assign(new Error('Chave inválida. Copie a chave de novo no painel (página FiveM).'), { status: 401 });
  const guild = require('../bot/registry').findGuild(guildId);
  if (!guild) throw Object.assign(new Error('O bot não está neste servidor do Discord.'), { status: 404 });
  if (!settings.isEnabled(guildId, 'fivem')) throw Object.assign(new Error('A integração FiveM está desligada no painel.'), { status: 403 });
  const cfg = settings.get(guildId, 'fivem');

  switch (action) {
    case 'status': {
      const online = Array.isArray(body.online) ? body.online.map(discordIdOf).filter(Boolean).slice(0, 2048) : null;
      const wasOffline = !row.last_seen || Date.now() - row.last_seen > ONLINE_MS;
      servers.heartbeat(guildId, {
        players: Math.max(0, Math.min(4096, parseInt(body.players, 10) || 0)),
        maxPlayers: Math.max(0, Math.min(4096, parseInt(body.maxPlayers, 10) || 0)),
        hostname: cleanName(body.hostname).slice(0, 100) || null,
        version: String(body.version || '').slice(0, 20) || null,
      });
      if (online) links.setOnline(guildId, online);
      if (wasOffline) updateStatusEmbed(guild).catch(() => null);
      return { ok: true, pending: actions.pending(guildId).length };
    }
    case 'identity': {
      const list = Array.isArray(body.players) ? body.players.slice(0, 64) : [body];
      const results = [];
      for (const p of list) results.push(await applyIdentity(guild, cfg, p || {}));
      return { ok: true, results };
    }
    case 'check':
      return canJoin(guild, cfg, body.discord);
    case 'actions':
      return { ok: true, actions: actions.pending(guildId) };
    case 'ack': {
      const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter(Number.isInteger).slice(0, 100) : [];
      return { ok: true, done: actions.ack(guildId, ids) };
    }
    default:
      throw Object.assign(new Error('Ação desconhecida.'), { status: 404 });
  }
}

// ───────────────────────────── Embed de status ─────────────────────────────

/** "cfx.re/join/abc123", "https://cfx.re/join/abc123" ou só "abc123" -> "abc123" */
function cfxCode(connect) {
  const m = String(connect || '').trim().match(/^(?:https?:\/\/)?cfx\.re\/join\/([a-z0-9]{4,10})\/?$/i) || String(connect || '').trim().match(/^([a-z0-9]{6})$/i);
  return m ? m[1].toLowerCase() : null;
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:');
}

/** Lê jogadores direto do servidor (dynamic.json), para quando o script não está instalado. */
async function fetchDynamic(endpoint) {
  const [host, port = '30120'] = endpoint.split(':');
  // Só IPv4 público: evita que o bot seja usado para acessar a rede interna da hospedagem.
  const addrs = net.isIPv4(host) ? [host] : (await dns.lookup(host, { all: true, family: 4 }).catch(() => [])).map((a) => a.address);
  if (!addrs.length || addrs.some(isPrivateIp)) return null;
  const res = await fetch(`http://${addrs[0]}:${port}/dynamic.json`, { signal: AbortSignal.timeout(4000), redirect: 'error' }).catch(() => null);
  if (!res?.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data || typeof data !== 'object') return null;
  return { players: Number(data.clients) || 0, maxPlayers: Number(data.sv_maxclients) || 0, hostname: cleanName(String(data.hostname || '').replace(/\^\d/g, '')) || null };
}

async function liveStatus(guildId, cfg = settings.get(guildId, 'fivem')) {
  const row = servers.find(guildId);
  if (row?.last_seen && Date.now() - row.last_seen < ONLINE_MS) {
    return { online: true, source: 'script', players: row.players, maxPlayers: row.max_players, hostname: row.hostname, lastSeen: row.last_seen };
  }
  if (cfg.endpoint) {
    const d = await fetchDynamic(cfg.endpoint).catch(() => null);
    if (d) return { online: true, source: 'endpoint', ...d, lastSeen: Date.now() };
  }
  return { online: false, source: row?.last_seen ? 'script' : cfg.endpoint ? 'endpoint' : 'none', players: 0, maxPlayers: row?.max_players || 0, hostname: row?.hostname || null, lastSeen: row?.last_seen || null };
}

function nextRestart(guildId, cfg) {
  if (!cfg.restartTimes.length) return null;
  return nextRun({ type: 'weekly', days: [1, 2, 3, 4, 5, 6, 7], times: cfg.restartTimes }, timezoneOf(guildId));
}

function buildStatusMessage(guild, cfg, st) {
  const color = parseInt(String(cfg.color || '#22c55e').replace('#', ''), 16);
  const embed = new EmbedBuilder().setColor(st.online ? color : 0xef4444).setTitle(cfg.serverName.slice(0, 256));
  if (cfg.description) embed.setDescription(cfg.description.slice(0, 1000));
  embed.addFields(
    { name: 'Status', value: st.online ? '🟢 Online' : '🔴 Offline', inline: true },
    { name: 'Jogadores', value: st.online ? `👥 **${st.players}**${st.maxPlayers ? `/${st.maxPlayers}` : ''}` : '—', inline: true },
  );
  const rr = nextRestart(guild.id, cfg);
  if (rr) {
    const s = Math.floor(rr / 1000);
    embed.addFields({ name: 'Próximo RR', value: `🔄 <t:${s}:t> (<t:${s}:R>)`, inline: true });
  }
  const code = cfxCode(cfg.connect);
  if (cfg.connect) embed.addFields({ name: 'Connect', value: `\`\`\`connect ${code ? `cfx.re/join/${code}` : cfg.connect}\`\`\`` });
  if (cfg.image) embed.setImage(cfg.image);
  embed.setFooter({ text: 'Atualiza sozinho a cada minuto' }).setTimestamp(new Date());
  const components = code ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://cfx.re/join/${code}`).setLabel('Conectar').setEmoji('🎮'))] : [];
  return { embeds: [embed], components };
}

/** Cria ou atualiza a mensagem de status no canal escolhido. */
async function updateStatusEmbed(guild, { force = false } = {}) {
  if (!settings.isEnabled(guild.id, 'fivem')) return { state: 'off' };
  const cfg = settings.get(guild.id, 'fivem');
  if (!cfg.statusChannel) return { state: 'no_channel' };
  const channel = guild.channels.cache.get(cfg.statusChannel);
  if (!channel?.isTextBased()) return { state: 'error', problem: 'Canal do status inválido ou inacessível.' };
  const st = await liveStatus(guild.id, cfg);
  const payload = buildStatusMessage(guild, cfg, st);
  // O horário relativo do Discord se atualiza sozinho: só edita quando algo mudou (ou a cada 10 min).
  const key = JSON.stringify([payload.embeds[0].toJSON().fields, cfg.serverName, cfg.description, cfg.image, cfg.color, cfg.connect, Math.floor(Date.now() / 600_000)]);
  if (!force && lastEmbed.get(guild.id) === key) return { state: 'unchanged' };
  if (cfg.statusMessageId) {
    const msg = await channel.messages.fetch(cfg.statusMessageId).catch(() => null);
    if (msg) {
      await msg.edit(payload);
      lastEmbed.set(guild.id, key);
      return { state: 'updated', url: msg.url };
    }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'fivem', { statusMessageId: msg.id });
  lastEmbed.set(guild.id, key);
  return { state: 'created', url: msg.url };
}

async function sweep(guilds) {
  for (const g of guilds) {
    if (!settings.isEnabled(g.id, 'fivem')) continue;
    const row = servers.find(g.id);
    if (row?.last_seen && Date.now() - row.last_seen > ONLINE_MS) links.allOffline(g.id);
    await updateStatusEmbed(g).catch((err) => logger.warn(`Status FiveM em ${g.name}: ${err.message}`));
  }
  actions.prune();
}

bus.on('settings:updated', ({ guildId, module }) => {
  if (module !== 'fivem' && module !== 'modules') return;
  const guild = require('../bot/registry').findGuild(guildId);
  if (guild) updateStatusEmbed(guild, { force: true }).catch(() => null);
});

module.exports = { handleApi, applyIdentity, canJoin, liveStatus, nextRestart, updateStatusEmbed, sweep, cfxCode, isPrivateIp, nicknameFor, ONLINE_MS };
