'use strict';

const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const { duty: repo, teams } = require('../database/repositories/engage');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('ponto');

/**
 * Equipes e bate-ponto: a equipe clica em "Entrar em serviço" e "Sair de serviço".
 * O bot conta as horas, mostra quem está em serviço agora, dá um cargo enquanto a pessoa
 * está em serviço e fecha sozinho quem esquecer de sair.
 */

const DAY = 86_400_000;
const canUse = (member, cfg) => !cfg.allowedRoles.length || hasAnyRole(member, [...cfg.allowedRoles, ...cfg.managerRoles], PermissionFlagsBits.ManageGuild);
const canManage = (member) => { const cfg = settings.get(member.guild.id, 'teams'); return hasAnyRole(member, cfg.managerRoles, PermissionFlagsBits.ManageGuild); };

function fmtMs(ms) {
  const m = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}min` : `${m}min`;
}

function teamOf(member, list) {
  if (!member) return null;
  return list.find((t) => t.role_id && member.roles.cache.has(t.role_id)) || null;
}

function onDutyText(guild) {
  const list = repo.onDuty(guild.id);
  if (!list.length) return '> *Ninguém em serviço agora.*';
  const all = teams.list(guild.id);
  const now = Date.now();
  const groups = new Map();
  for (const s of list) {
    const t = teamOf(guild.members.cache.get(s.user_id), all);
    const key = t ? `${t.emoji ? `${t.emoji} ` : ''}**${t.name}**` : '👤 **Sem equipe**';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(`> 🟢 <@${s.user_id}> · há **${fmtMs(now - s.started_at)}** · desde <t:${Math.floor(s.started_at / 1000)}:t>`);
  }
  const out = [];
  let shown = 0;
  for (const [team, lines] of groups) {
    if (shown >= 40) break;
    out.push(`${team} · ${lines.length}`, ...lines.slice(0, 40 - shown), '');
    shown += lines.length;
  }
  if (list.length > 40) out.push(`*… e mais ${list.length - 40}.*`);
  return out.join('\n').trim();
}

function panelPayload(guild, cfg = settings.get(guild.id, 'teams')) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('pt:in').setLabel('Entrar em serviço').setEmoji('🟢').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('pt:out').setLabel('Sair de serviço').setEmoji('🔴').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('pt:me').setLabel('Minhas horas').setEmoji('⏱️').setStyle(ButtonStyle.Secondary),
  );
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [row] });
  if (cfg.showOnDuty) {
    payload.embeds = [...(payload.embeds || []), new EmbedBuilder().setColor(0x22c55e).setTitle(`👥 Em serviço agora · ${repo.onDuty(guild.id).length}`)
      .setDescription(onDutyText(guild).slice(0, 4096)).setFooter({ text: 'Atualiza sozinho' }).setTimestamp(new Date())].slice(0, 10);
  }
  return payload;
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'teams');
  if (!cfg.panelChannel) throw new Error('Escolha o canal onde a mensagem do bate-ponto vai ficar.');
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal do bate-ponto inválido ou inacessível.');
  const payload = panelPayload(guild, cfg);
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'teams', { panelMessageId: msg.id });
  return msg;
}

const pending = new Map();
function refreshPanel(guild) {
  if (pending.has(guild.id)) return;
  const t = setTimeout(async () => {
    pending.delete(guild.id);
    const cfg = settings.get(guild.id, 'teams');
    if (!cfg.panelChannel || !cfg.panelMessageId || !cfg.showOnDuty) return;
    const channel = guild.channels.cache.get(cfg.panelChannel);
    const msg = channel?.isTextBased() ? await channel.messages.fetch(cfg.panelMessageId).catch(() => null) : null;
    if (msg) await msg.edit(panelPayload(guild, cfg)).catch((err) => logger.warn(`Não consegui atualizar o bate-ponto: ${err.message}`));
  }, 3000);
  t.unref?.();
  pending.set(guild.id, t);
}

async function log(guild, text, color) {
  const cfg = settings.get(guild.id, 'teams');
  const channel = cfg.logChannel ? guild.channels.cache.get(cfg.logChannel) : null;
  if (channel?.isTextBased()) await channel.send({ embeds: [new EmbedBuilder().setColor(color).setDescription(text).setTimestamp(new Date())], allowedMentions: { parse: [] } }).catch(() => null);
}

async function setDutyRole(guild, userId, on) {
  const cfg = settings.get(guild.id, 'teams');
  if (!cfg.onDutyRole) return;
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return;
  if (on && !member.roles.cache.has(cfg.onDutyRole)) await member.roles.add(cfg.onDutyRole, 'Entrou em serviço').catch(() => null);
  if (!on && member.roles.cache.has(cfg.onDutyRole)) await member.roles.remove(cfg.onDutyRole, 'Saiu de serviço').catch(() => null);
}

async function start(guild, member) {
  if (repo.open(guild.id, member.id)) return { ok: false, reason: 'already' };
  const s = repo.start(guild.id, member.id, member.user?.tag || member.user?.username || member.id);
  await setDutyRole(guild, member.id, true);
  await log(guild, `🟢 <@${member.id}> entrou em serviço.`, 0x22c55e);
  refreshPanel(guild);
  bus.realtime(guild.id, 'duty:update', {});
  return { ok: true, session: s };
}

async function stop(guild, userId, { by = null, at } = {}) {
  const open = repo.open(guild.id, userId);
  if (!open) return { ok: false, reason: 'not' };
  const s = repo.stop(open.id, by, at);
  const ms = s.ended_at - s.started_at;
  await setDutyRole(guild, userId, false);
  await log(guild, `🔴 <@${userId}> saiu de serviço depois de **${fmtMs(ms)}**.${by ? `\n> Fechado por ${by}.` : ''}`, by ? 0xf59e0b : 0xef4444);
  refreshPanel(guild);
  bus.realtime(guild.id, 'duty:update', {});
  return { ok: true, session: s, ms };
}

function off(interaction) {
  if (settings.isEnabled(interaction.guildId, 'teams')) return null;
  return interaction.reply({ embeds: [quick.error('O bate-ponto está desligado no momento.')], flags: MessageFlags.Ephemeral });
}

async function handleIn(interaction) {
  if (off(interaction)) return null;
  const cfg = settings.get(interaction.guildId, 'teams');
  if (!canUse(interaction.member, cfg)) return interaction.reply({ embeds: [quick.error('Você não tem permissão para bater ponto.')], flags: MessageFlags.Ephemeral });
  const r = await start(interaction.guild, interaction.member);
  return interaction.reply({ embeds: [r.ok ? quick.success('Você entrou em serviço. Bom trabalho! Lembre de clicar em **Sair de serviço** no fim.') : quick.info('Você já está em serviço.')], flags: MessageFlags.Ephemeral });
}

async function handleOut(interaction) {
  if (off(interaction)) return null;
  const r = await stop(interaction.guild, interaction.user.id);
  return interaction.reply({ embeds: [r.ok ? quick.success(`Você saiu de serviço. Tempo desta vez: **${fmtMs(r.ms)}**.`) : quick.info('Você não está em serviço.')], flags: MessageFlags.Ephemeral });
}

function hoursOf(guildId, userId) {
  const now = Date.now();
  const sum = (since) => repo.ranking(guildId, since).find((r) => r.user_id === userId)?.ms || 0;
  return { today: sum(now - DAY), week: sum(now - 7 * DAY), month: sum(now - 30 * DAY), open: repo.open(guildId, userId) };
}

async function handleMe(interaction) {
  if (off(interaction)) return null;
  const h = hoursOf(interaction.guildId, interaction.user.id);
  const embed = new EmbedBuilder().setColor(0x22c55e).setTitle('⏱️ Suas horas em serviço').addFields(
    { name: 'Últimas 24 horas', value: fmtMs(h.today), inline: true },
    { name: 'Últimos 7 dias', value: fmtMs(h.week), inline: true },
    { name: 'Últimos 30 dias', value: fmtMs(h.month), inline: true },
  ).setDescription(h.open ? `🟢 Em serviço desde <t:${Math.floor(h.open.started_at / 1000)}:t>.` : '🔴 Fora de serviço.');
  return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

/** Fecha quem esqueceu de sair (agendador). */
async function sweep(findGuild) {
  const cache = new Map();
  for (const s of repo.stale(Date.now() - 2 * 3600_000)) {
    if (!cache.has(s.guild_id)) cache.set(s.guild_id, settings.get(s.guild_id, 'teams').maxHours);
    const max = cache.get(s.guild_id);
    if (!max || Date.now() - s.started_at < max * 3600_000) continue;
    const guild = findGuild(s.guild_id);
    if (!guild) continue;
    await stop(guild, s.user_id, { by: `o bot (passou de ${max}h em serviço)`, at: s.started_at + max * 3600_000 }).catch(() => null);
  }
}

module.exports = { start, stop, publishPanel, refreshPanel, handleIn, handleOut, handleMe, sweep, hoursOf, fmtMs, canManage, teamOf };
