'use strict';

const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const { polls: repo } = require('../database/repositories/engage');
const { quick } = require('../utils/messageBuilder');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('enquetes');

/**
 * Enquetes: pergunta com até 10 opções, voto por botão (uma ou várias escolhas),
 * resultado com barras, prazo opcional e encerramento automático.
 */

const LETTERS = ['🇦', '🇧', '🇨', '🇩', '🇪', '🇫', '🇬', '🇭', '🇮', '🇯'];
const DAY = 86_400_000;
const colorOf = (guildId) => parseInt((settings.get(guildId, 'polls').color || '#22c55e').slice(1), 16);
const canManage = (member) => hasAnyRole(member, settings.get(member.guild.id, 'polls').managerRoles, PermissionFlagsBits.ManageGuild);

function bar(pct, size = 14) {
  const full = Math.round((pct / 100) * size);
  return '█'.repeat(full) + '░'.repeat(size - full);
}

function buildMessage(p) {
  const { counts, voters } = repo.results(p.id, p.options.length);
  const total = counts.reduce((a, b) => a + b, 0);
  const closed = p.status !== 'open';
  const show = !p.hide_results || closed;
  const max = Math.max(...counts);
  const lines = p.options.map((opt, i) => {
    if (!show) return `${LETTERS[i]} ${opt}`;
    const pct = total ? Math.round((counts[i] / total) * 100) : 0;
    const win = closed && total && counts[i] === max ? ' 🏆' : '';
    return `${LETTERS[i]} **${opt}**${win}\n\`${bar(pct)}\` ${pct}% · ${counts[i]} voto(s)`;
  });
  const info = [];
  info.push(p.multi ? 'Pode escolher mais de uma opção.' : 'Escolha uma opção. Clique de novo para tirar o voto.');
  if (closed) info.push(`**Enquete encerrada.**${p.ended_at ? ` <t:${Math.floor(p.ended_at / 1000)}:R>` : ''}`);
  else if (p.ends_at) info.push(`Termina <t:${Math.floor(p.ends_at / 1000)}:R>`);
  if (p.hide_results && !closed) info.push('O resultado aparece quando a enquete terminar.');
  const embed = new EmbedBuilder().setColor(closed ? 0x64748b : colorOf(p.guild_id)).setTitle(`📊 ${p.question}`.slice(0, 256))
    .setDescription(`${lines.join('\n\n')}\n\n${info.join('\n')}`.slice(0, 4096))
    .setFooter({ text: `Enquete #${p.id} · ${voters} pessoa(s) votaram${p.host_tag ? ` · por ${p.host_tag}` : ''}` });
  const rows = [];
  for (let i = 0; i < p.options.length; i += 5) {
    rows.push(new ActionRowBuilder().addComponents(p.options.slice(i, i + 5).map((opt, j) => new ButtonBuilder()
      .setCustomId(`pl:v:${p.id}:${i + j}`).setEmoji(LETTERS[i + j]).setLabel(opt.slice(0, 40)).setStyle(ButtonStyle.Secondary).setDisabled(closed))));
  }
  return { embeds: [embed], components: rows };
}

async function refresh(guild, p) {
  if (!p.message_id) return;
  const channel = guild.channels.cache.get(p.channel_id);
  const msg = channel?.isTextBased() ? await channel.messages.fetch(p.message_id).catch(() => null) : null;
  if (msg) await msg.edit(buildMessage(p)).catch(() => null);
}

const pending = new Map();
function scheduleRefresh(guild, id) {
  if (pending.has(id)) return;
  const t = setTimeout(() => {
    pending.delete(id);
    const p = repo.find(id);
    if (p) refresh(guild, p).catch(() => null);
  }, 3000);
  t.unref?.();
  pending.set(id, t);
}

/** data: { channel_id, question, options[], multi, hide_results, duration_ms } */
async function create(guild, data, host) {
  const channel = guild.channels.cache.get(data.channel_id);
  if (!channel?.isTextBased()) throw new Error('Canal inválido ou inacessível.');
  const options = [...new Set((data.options || []).map((o) => String(o).trim().slice(0, 80)).filter(Boolean))];
  if (options.length < 2 || options.length > 10) throw new Error('A enquete precisa ter de 2 a 10 opções diferentes.');
  const question = String(data.question || '').trim().slice(0, 240);
  if (question.length < 3) throw new Error('Escreva a pergunta.');
  if (data.duration_ms && (data.duration_ms < 60_000 || data.duration_ms > 60 * DAY)) throw new Error('O prazo precisa ser entre 1 minuto e 60 dias.');
  const p = repo.create({
    guild_id: guild.id, channel_id: channel.id, question, options, multi: !!data.multi, hide_results: !!data.hide_results,
    ends_at: data.duration_ms ? Date.now() + data.duration_ms : null, host_id: host?.id, host_tag: host?.tag,
  });
  const cfg = settings.get(guild.id, 'polls');
  try {
    const msg = await channel.send({ content: cfg.pingRole ? `<@&${cfg.pingRole}>` : undefined, ...buildMessage(p), allowedMentions: { roles: cfg.pingRole ? [cfg.pingRole] : [] } });
    repo.setMessage(p.id, msg.id);
    p.message_id = msg.id;
    p.url = msg.url;
  } catch (err) {
    repo.remove(p.id);
    throw new Error(`Não consegui enviar a enquete em #${channel.name}: ${err.message}`);
  }
  bus.realtime(guild.id, 'poll:update', { id: p.id });
  return p;
}

async function handleVote(interaction, id, option) {
  const reply = (embed) => interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  const p = repo.find(Number(id));
  const idx = Number(option);
  if (!p || p.guild_id !== interaction.guildId) return reply(quick.error('Enquete não encontrada.'));
  if (p.status !== 'open' || (p.ends_at && p.ends_at <= Date.now())) return reply(quick.error('Esta enquete já terminou.'));
  if (!Number.isInteger(idx) || idx < 0 || idx >= p.options.length) return reply(quick.error('Opção inválida.'));
  const cfg = settings.get(interaction.guildId, 'polls');
  if (cfg.voterRoles.length && !hasAnyRole(interaction.member, cfg.voterRoles)) return reply(quick.error('Você não tem o cargo necessário para votar.'));
  const r = repo.vote(p.id, interaction.user.id, idx, p.multi);
  scheduleRefresh(interaction.guild, p.id);
  bus.realtime(interaction.guildId, 'poll:update', { id: p.id });
  const opt = `**${p.options[idx]}**`;
  return reply(r === 'removed' ? quick.info(`Você tirou o voto em ${opt}.`) : r === 'changed' ? quick.success(`Voto trocado para ${opt}.`) : quick.success(`Voto registrado em ${opt}.`));
}

async function close(guild, id) {
  const p = repo.find(Number(id));
  if (!p || p.guild_id !== guild.id) throw new Error('Enquete não encontrada.');
  if (p.status !== 'open') throw new Error('Esta enquete já terminou.');
  repo.close(p.id);
  const done = repo.find(p.id);
  await refresh(guild, done);
  const channel = guild.channels.cache.get(p.channel_id);
  if (channel?.isTextBased() && p.message_id) {
    const { counts } = repo.results(p.id, p.options.length);
    const max = Math.max(...counts);
    const winners = max ? p.options.filter((_, i) => counts[i] === max) : [];
    await channel.send({
      content: winners.length ? `📊 A enquete **${p.question}** terminou! Mais votado: **${winners.join(' / ')}** (${max} voto(s)).` : `📊 A enquete **${p.question}** terminou sem votos.`,
      reply: { messageReference: p.message_id, failIfNotExists: false }, allowedMentions: { parse: [] },
    }).catch(() => null);
  }
  bus.realtime(guild.id, 'poll:update', { id: p.id });
  return done;
}

async function remove(guild, id) {
  const p = repo.find(Number(id));
  if (!p || p.guild_id !== guild.id) throw new Error('Enquete não encontrada.');
  const channel = guild.channels.cache.get(p.channel_id);
  const msg = channel?.isTextBased() && p.message_id ? await channel.messages.fetch(p.message_id).catch(() => null) : null;
  await msg?.delete().catch(() => null);
  repo.remove(p.id);
  bus.realtime(guild.id, 'poll:update', { id: p.id });
}

async function processDue(findGuild) {
  for (const p of repo.due()) {
    const guild = findGuild(p.guild_id);
    if (!guild) continue;
    await close(guild, p.id).catch((err) => logger.warn(`Enquete #${p.id}: ${err.message}`));
  }
}

module.exports = { create, close, remove, handleVote, processDue, canManage, buildMessage };
