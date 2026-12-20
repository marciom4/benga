'use strict';

const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { DateTime } = require('luxon');
const settings = require('../services/settingsService');
const stats = require('../database/repositories/stats');
const engage = require('../database/repositories/engage');
const { dayKey } = require('../utils/time');
const logger = require('../utils/logger')('relatorios');

/**
 * Relatórios: junta os números do servidor num período (membros, mensagens, tickets, vendas,
 * loja, farm, avaliações, bate-ponto, eventos) e manda sozinho toda semana ou todo mês.
 */

const DAY = 86_400_000;
const n = (v) => Number(v || 0).toLocaleString('pt-BR');
const money = (v, cur) => `${cur} ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const hours = (ms) => `${Math.round((ms || 0) / 360_000) / 10}h`;
const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

/** Números do período [since, until). */
function collect(guild, since, until = Date.now()) {
  const tz = settings.get(guild.id, 'general').timezone || 'America/Sao_Paulo';
  const from = dayKey(since, tz);
  const to = dayKey(until - 1, tz);
  const days = stats.range(guild.id, from).filter((d) => d.date <= to);
  const sum = Object.fromEntries(stats.FIELDS.map((f) => [f, days.reduce((a, d) => a + (d[f] || 0), 0)]));
  const r = {
    period: { since, until, days: Math.max(1, Math.round((until - since) / DAY)) },
    members: guild.memberCount,
    ...sum,
    reviews: engage.reviews.summary(guild.id, since),
    dutyMs: engage.duty.totalMs(guild.id, since),
    dutyTop: engage.duty.ranking(guild.id, since).slice(0, 5),
    events: engage.events.countSince(guild.id, since),
    polls: engage.polls.countSince(guild.id, since),
    sales: safe(() => require('../database/repositories/sales').summary(guild.id, since, until), null),
    store: safe(() => require('../database/repositories/store').summary(guild.id, since, until), null),
    farm: safe(() => require('../database/repositories/farm').entries.counts(guild.id, since), null),
  };
  r.growth = (r.joins || 0) - (r.leaves || 0);
  return r;
}

function buildEmbed(guild, r) {
  const fmtDay = (ms) => DateTime.fromMillis(ms).setZone(settings.get(guild.id, 'general').timezone || 'America/Sao_Paulo').toFormat('dd/MM');
  const salesCur = settings.get(guild.id, 'sales').currency || '$';
  const storeCur = settings.get(guild.id, 'store').currency || 'R$';
  const embed = new EmbedBuilder().setColor(0x22c55e).setTitle(`📈 Relatório de ${guild.name}`)
    .setDescription(`De **${fmtDay(r.period.since)}** a **${fmtDay(r.period.until - 1)}** (${r.period.days} dia(s))`)
    .addFields(
      { name: '👥 Membros', value: `${n(r.members)} no total\n+${n(r.joins)} entraram · -${n(r.leaves)} saíram\nSaldo: **${r.growth >= 0 ? '+' : ''}${n(r.growth)}**`, inline: true },
      { name: '💬 Atividade', value: `${n(r.messages)} mensagens\n${hours((r.voice_minutes || 0) * 60_000)} em call\n${n(r.commands)} comandos`, inline: true },
      { name: '🎫 Atendimento', value: `${n(r.tickets_opened)} tickets abertos\n${n(r.tickets_closed)} fechados\n${n(r.suggestions)} sugestões`, inline: true },
    );
  const more = [];
  if (r.reviews.total) more.push({ name: '⭐ Avaliações', value: `Média **${r.reviews.avg.toFixed(1)}**\n${n(r.reviews.total)} avaliação(ões)`, inline: true });
  if (r.store?.count) more.push({ name: '🛒 Loja', value: `${money(r.store.revenue, storeCur)}\n${n(r.store.count)} compra(s) pagas`, inline: true });
  if (r.sales?.count) more.push({ name: '💰 Vendas da facção', value: `${money(r.sales.revenue, salesCur)}\n${n(r.sales.count)} venda(s)`, inline: true });
  if (r.farm?.total) more.push({ name: '🌱 Farm', value: `${n(r.farm.approved)} aprovados\n${n(r.farm.pending)} aguardando`, inline: true });
  if (r.dutyMs) more.push({ name: '⏱️ Bate-ponto', value: `${hours(r.dutyMs)} em serviço\n${r.dutyTop.slice(0, 3).map((t, i) => `${i + 1}. <@${t.user_id}> ${hours(t.ms)}`).join('\n')}`, inline: true });
  if (r.events || r.polls) more.push({ name: '📅 Comunidade', value: `${n(r.events)} evento(s)\n${n(r.polls)} enquete(s)`, inline: true });
  if (r.mod_actions || r.automod) more.push({ name: '🛡️ Moderação', value: `${n(r.mod_actions)} punições\n${n(r.automod)} bloqueios automáticos`, inline: true });
  if (r.registrations) more.push({ name: '📋 Registros', value: `${n(r.registrations)} registro(s)`, inline: true });
  embed.addFields(more.slice(0, 22)).setFooter({ text: 'Relatório automático' }).setTimestamp(new Date());
  return embed;
}

function csv(r) {
  const rows = [
    ['Período (dias)', r.period.days], ['Membros', r.members], ['Entraram', r.joins], ['Saíram', r.leaves], ['Mensagens', r.messages],
    ['Minutos em call', r.voice_minutes], ['Comandos', r.commands], ['Tickets abertos', r.tickets_opened], ['Tickets fechados', r.tickets_closed],
    ['Sugestões', r.suggestions], ['Registros', r.registrations], ['Punições', r.mod_actions], ['Bloqueios automáticos', r.automod],
    ['Avaliações', r.reviews.total], ['Média das avaliações', r.reviews.avg ?? ''], ['Horas em serviço', Math.round((r.dutyMs || 0) / 36_000) / 100],
    ['Eventos criados', r.events], ['Enquetes criadas', r.polls], ['Loja: compras pagas', r.store?.count ?? ''], ['Loja: faturamento', r.store?.revenue ?? ''],
    ['Vendas da facção', r.sales?.count ?? ''], ['Vendas: faturamento', r.sales?.revenue ?? ''], ['Farm aprovados', r.farm?.approved ?? ''],
  ];
  return `\uFEFFIndicador;Valor\n${rows.map(([k, v]) => `${k};${v ?? 0}`).join('\n')}\n`;
}

async function send(guild, { days } = {}) {
  const cfg = settings.get(guild.id, 'reports');
  const channel = cfg.channel ? guild.channels.cache.get(cfg.channel) : null;
  if (!channel?.isTextBased()) throw new Error('Escolha o canal onde o relatório vai ser enviado.');
  const span = days || (cfg.frequency === 'monthly' ? 30 : cfg.frequency === 'daily' ? 1 : 7);
  const until = Date.now();
  const r = collect(guild, until - span * DAY, until);
  const files = cfg.attachCsv ? [new AttachmentBuilder(Buffer.from(csv(r), 'utf8'), { name: `relatorio-${dayKey(until)}.csv` })] : [];
  const msg = await channel.send({ content: cfg.mentionRole ? `<@&${cfg.mentionRole}>` : undefined, embeds: [buildEmbed(guild, r)], files, allowedMentions: { roles: cfg.mentionRole ? [cfg.mentionRole] : [] } });
  return msg;
}

/** Chave do período atual, para mandar só uma vez por dia / semana / mês. */
function periodKey(cfg, now) {
  if (cfg.frequency === 'daily') return now.toFormat('yyyy-MM-dd');
  if (cfg.frequency === 'monthly') return now.toFormat('yyyy-MM');
  return `${now.weekYear}-W${now.weekNumber}`;
}

/** Agendador: confere se chegou a hora do relatório de cada servidor. */
async function tick(guilds) {
  for (const guild of guilds) {
    if (!settings.isEnabled(guild.id, 'reports')) continue;
    const cfg = settings.get(guild.id, 'reports');
    if (!cfg.channel || cfg.frequency === 'off') continue;
    const now = DateTime.now().setZone(settings.get(guild.id, 'general').timezone || 'America/Sao_Paulo');
    if (now.hour < cfg.hour) continue;
    if (cfg.frequency === 'weekly' && now.weekday !== cfg.weekday) continue;
    if (cfg.frequency === 'monthly' && now.day !== 1) continue;
    const key = periodKey(cfg, now);
    if (cfg.lastSentKey === key) continue;
    settings.patchInternal(guild.id, 'reports', { lastSentKey: key });
    await send(guild).catch((err) => logger.warn(`Relatório de ${guild.name}: ${err.message}`));
  }
}

module.exports = { collect, buildEmbed, send, tick, csv };
