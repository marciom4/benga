'use strict';

const crypto = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const repo = require('../database/repositories/giveaways');
const bus = require('../services/eventBus');
const { quick } = require('../utils/messageBuilder');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('sorteios');

/**
 * Sorteios: mensagem com botão "Participar", requisitos opcionais (cargo, nível, tempo no servidor),
 * fim automático, novo sorteio do ganhador e cancelamento.
 */

const DAY = 86_400_000;
const colorOf = (guildId) => parseInt(settings.get(guildId, 'giveaways').color.slice(1), 16);

function canManage(member) {
  return hasAnyRole(member, settings.get(member.guild.id, 'giveaways').managerRoles, PermissionFlagsBits.ManageGuild);
}

function requirementsText(g) {
  const parts = [];
  if (g.required_roles.length) parts.push(`Ter o cargo ${g.required_roles.map((r) => `<@&${r}>`).join(' ou ')}`);
  if (g.min_level) parts.push(`Nível ${g.min_level} ou mais`);
  if (g.min_days) parts.push(`Estar no servidor há ${g.min_days} dia(s) ou mais`);
  return parts.join('\n');
}

function buildMessage(g, count) {
  const cfg = settings.get(g.guild_id, 'giveaways');
  const ended = g.status !== 'running';
  const ts = Math.floor(g.ends_at / 1000);
  const embed = new EmbedBuilder().setColor(ended ? 0x64748b : colorOf(g.guild_id)).setTitle(`${cfg.emoji} ${g.prize}`.slice(0, 256));
  const lines = [];
  if (g.description) lines.push(g.description, '');
  if (ended) {
    lines.push(g.status === 'cancelled' ? '**Sorteio cancelado.**' : g.winner_ids.length ? `**Ganhador(es):** ${g.winner_ids.map((id) => `<@${id}>`).join(', ')}` : '**Ninguém participou.**');
    lines.push(`Encerrado <t:${ts}:R>`);
  } else {
    lines.push(`Termina <t:${ts}:R> (<t:${ts}:f>)`);
  }
  lines.push(`Ganhadores: **${g.winners}** · Participantes: **${count}**`);
  if (g.host_id) lines.push(`Criado por <@${g.host_id}>`);
  const req = requirementsText(g);
  if (req) lines.push('', '**Requisitos**', req);
  embed.setDescription(lines.join('\n').slice(0, 4000)).setFooter({ text: `Sorteio #${g.id}` }).setTimestamp(new Date(g.ends_at));
  const button = new ButtonBuilder().setCustomId(`gw:join:${g.id}`).setLabel(ended ? 'Encerrado' : 'Participar').setStyle(ended ? ButtonStyle.Secondary : ButtonStyle.Success).setDisabled(ended);
  try { button.setEmoji(cfg.emoji); } catch { /* emoji inválido: botão sem emoji */ }
  const row = new ActionRowBuilder().addComponents(button);
  return { embeds: [embed], components: [row] };
}

async function refreshMessage(guild, g) {
  if (!g.message_id) return;
  const channel = guild.channels.cache.get(g.channel_id);
  const msg = channel && await channel.messages.fetch(g.message_id).catch(() => null);
  if (msg) await msg.edit(buildMessage(g, repo.count(g.id))).catch(() => null);
}

// Atualiza a contagem de participantes no máximo a cada 5 segundos por sorteio.
const pendingRefresh = new Map();
function scheduleRefresh(guild, id) {
  if (pendingRefresh.has(id)) return;
  pendingRefresh.set(id, setTimeout(() => {
    pendingRefresh.delete(id);
    const g = repo.find(id);
    if (g?.status === 'running') refreshMessage(guild, g).catch(() => null);
  }, 5000));
}

/**
 * Cria e publica um sorteio.
 * data: { channel_id, prize, description, winners, duration_ms, required_roles, min_level, min_days }
 */
async function create(guild, data, host) {
  const channel = guild.channels.cache.get(data.channel_id);
  if (!channel?.isTextBased()) throw new Error('Canal inválido ou inacessível.');
  if (!data.duration_ms || data.duration_ms < 60_000 || data.duration_ms > 60 * DAY) throw new Error('A duração precisa ser entre 1 minuto e 60 dias.');
  const g = repo.create({
    guild_id: guild.id, channel_id: channel.id, prize: data.prize, description: data.description, winners: data.winners || 1,
    ends_at: Date.now() + data.duration_ms, host_id: host?.id || null, host_tag: host?.tag || null,
    required_roles: data.required_roles || [], min_level: data.min_level || 0, min_days: data.min_days || 0,
  });
  const cfg = settings.get(guild.id, 'giveaways');
  try {
    const msg = await channel.send({ content: cfg.pingRole ? `<@&${cfg.pingRole}>` : undefined, ...buildMessage(g, 0), allowedMentions: { roles: cfg.pingRole ? [cfg.pingRole] : [] } });
    repo.setMessage(g.id, msg.id);
    g.message_id = msg.id;
    g.url = msg.url;
  } catch (err) {
    repo.finish(g.id, 'cancelled', []);
    throw new Error(`Não consegui enviar a mensagem em #${channel.name}: ${err.message}`);
  }
  bus.realtime(guild.id, 'giveaway:update', { id: g.id });
  return g;
}

/** Confere os requisitos de um participante. Devolve null se pode ou o motivo. */
function checkRequirements(member, g) {
  if (g.required_roles.length && !g.required_roles.some((r) => member.roles.cache.has(r))) return `Você precisa ter o cargo ${g.required_roles.map((r) => `<@&${r}>`).join(' ou ')}.`;
  if (g.min_level) {
    const lvl = require('./levels').profile(member.guild.id, member.id).level;
    if (lvl < g.min_level) return `Você precisa estar no nível ${g.min_level} (você está no ${lvl}).`;
  }
  if (g.min_days && member.joinedTimestamp && Date.now() - member.joinedTimestamp < g.min_days * DAY) return `Você precisa estar no servidor há pelo menos ${g.min_days} dia(s).`;
  return null;
}

async function handleJoin(interaction, id) {
  const g = repo.find(Number(id));
  const reply = (embed) => interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  if (!g || g.guild_id !== interaction.guildId) return reply(quick.error('Sorteio não encontrado.'));
  if (g.status !== 'running' || g.ends_at <= Date.now()) return reply(quick.error('Este sorteio já terminou.'));
  const problem = checkRequirements(interaction.member, g);
  if (problem) return reply(quick.error(problem));
  const joined = repo.toggleEntry(g.id, interaction.user.id);
  scheduleRefresh(interaction.guild, g.id);
  return reply(joined ? quick.success(`Você está participando do sorteio **${g.prize}**! Boa sorte 🍀\nClique de novo para sair.`) : quick.info('Você saiu do sorteio. Clique de novo para voltar.'));
}

/** Sorteia `count` ganhadores entre os participantes que ainda cumprem os requisitos. */
async function pickWinners(guild, g, count, exclude = []) {
  const pool = repo.entries(g.id).filter((id) => !exclude.includes(id));
  const winners = [];
  while (pool.length && winners.length < count) {
    const [id] = pool.splice(crypto.randomInt(pool.length), 1);
    const member = await guild.members.fetch(id).catch(() => null);
    if (!member || checkRequirements(member, g)) continue;
    winners.push(id);
  }
  return winners;
}

async function announceWinners(guild, g, winners, reroll = false) {
  const cfg = settings.get(guild.id, 'giveaways');
  const channel = guild.channels.cache.get(g.channel_id);
  if (channel?.isTextBased()) {
    const text = winners.length
      ? `${cfg.emoji} ${reroll ? 'Novo sorteio! ' : ''}Parabéns ${winners.map((id) => `<@${id}>`).join(', ')}! Você${winners.length > 1 ? 's' : ''} ganhou **${g.prize}**!`
      : `Ninguém participou do sorteio **${g.prize}**, então não houve ganhador.`;
    await channel.send({ content: text, allowedMentions: { users: winners }, reply: g.message_id ? { messageReference: g.message_id, failIfNotExists: false } : undefined }).catch(() => null);
  }
  if (cfg.dmWinners) {
    for (const id of winners) {
      const user = await guild.client.users.fetch(id).catch(() => null);
      await user?.send(`${cfg.emoji} Você ganhou **${g.prize}** no servidor **${guild.name}**! Fale com a equipe para receber o prêmio.`).catch(() => null);
    }
  }
}

async function end(guild, id) {
  const g = repo.find(Number(id));
  if (!g || g.guild_id !== guild.id) throw new Error('Sorteio não encontrado.');
  if (g.status !== 'running') throw new Error('Este sorteio já terminou.');
  const winners = await pickWinners(guild, g, g.winners);
  repo.finish(g.id, 'ended', winners);
  const done = repo.find(g.id);
  await refreshMessage(guild, done);
  await announceWinners(guild, done, winners);
  bus.realtime(guild.id, 'giveaway:update', { id: g.id });
  return done;
}

async function reroll(guild, id, count = 1) {
  const g = repo.find(Number(id));
  if (!g || g.guild_id !== guild.id) throw new Error('Sorteio não encontrado.');
  if (g.status !== 'ended') throw new Error('Só dá para sortear de novo um sorteio encerrado.');
  const winners = await pickWinners(guild, g, count, g.winner_ids);
  if (!winners.length) throw new Error('Não sobrou ninguém para sortear.');
  repo.setWinners(g.id, [...g.winner_ids, ...winners]);
  await refreshMessage(guild, repo.find(g.id));
  await announceWinners(guild, g, winners, true);
  bus.realtime(guild.id, 'giveaway:update', { id: g.id });
  return winners;
}

async function cancel(guild, id) {
  const g = repo.find(Number(id));
  if (!g || g.guild_id !== guild.id) throw new Error('Sorteio não encontrado.');
  if (g.status !== 'running') throw new Error('Este sorteio já terminou.');
  repo.finish(g.id, 'cancelled', []);
  await refreshMessage(guild, repo.find(g.id));
  bus.realtime(guild.id, 'giveaway:update', { id: g.id });
}

/** Encerra os sorteios vencidos (agendador). */
async function processDue(findGuild) {
  for (const g of repo.due()) {
    const guild = findGuild(g.guild_id);
    if (!guild) continue;
    await end(guild, g.id).catch((err) => logger.warn(`Sorteio #${g.id}: ${err.message}`));
  }
}

module.exports = { create, end, reroll, cancel, handleJoin, processDue, canManage, buildMessage, checkRequirements, pickWinners };
