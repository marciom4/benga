'use strict';

const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const { events: repo } = require('../database/repositories/engage');
const { quick } = require('../utils/messageBuilder');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('eventos');

/**
 * Eventos com inscrição: mensagem com Participar / Talvez / Sair, limite de vagas,
 * cargo opcional para os inscritos, lembrete antes de começar e encerramento automático.
 */

const STATUS = { open: 'Inscrições abertas', closed: 'Inscrições fechadas', ended: 'Evento encerrado', cancelled: 'Evento cancelado' };
const canManage = (member) => hasAnyRole(member, settings.get(member.guild.id, 'events').managerRoles, PermissionFlagsBits.ManageGuild);

function buildMessage(e) {
  const list = repo.attendees(e.id);
  const yes = list.filter((a) => a.status === 'yes');
  const maybe = list.filter((a) => a.status === 'maybe');
  const ts = Math.floor(e.starts_at / 1000);
  const done = e.status === 'ended' || e.status === 'cancelled';
  const lines = [];
  if (e.description) lines.push(e.description, '');
  lines.push(`🗓️ **Quando:** <t:${ts}:F> (<t:${ts}:R>)`);
  if (e.location) lines.push(`📍 **Onde:** ${e.location}`);
  lines.push(`🎟️ **Vagas:** ${e.slots ? `${yes.length}/${e.slots}${yes.length >= e.slots ? ' (lotado)' : ''}` : `${yes.length} confirmado(s), sem limite`}`);
  if (e.role_id) lines.push(`🏷️ Quem confirmar recebe o cargo <@&${e.role_id}>`);
  lines.push(`\n**${STATUS[e.status] || e.status}**`);
  const names = yes.slice(0, 40).map((a, i) => `${i + 1}. <@${a.user_id}>`).join('\n') || '*Ninguém ainda.*';
  const embed = new EmbedBuilder().setColor(done ? 0x64748b : parseInt((settings.get(e.guild_id, 'events').color || '#22c55e').slice(1), 16))
    .setTitle(`📅 ${e.title}`.slice(0, 256)).setDescription(lines.join('\n').slice(0, 4000))
    .addFields({ name: `✅ Confirmados (${yes.length})`, value: (yes.length > 40 ? `${names}\n*… e mais ${yes.length - 40}.*` : names).slice(0, 1024) });
  if (maybe.length) embed.addFields({ name: `🤔 Talvez (${maybe.length})`, value: maybe.slice(0, 30).map((a) => `<@${a.user_id}>`).join(', ').slice(0, 1024) });
  if (e.image && /^https:\/\//.test(e.image)) embed.setImage(e.image);
  embed.setFooter({ text: `Evento #${e.id}${e.host_tag ? ` · criado por ${e.host_tag}` : ''}` }).setTimestamp(new Date(e.starts_at));
  const off = e.status !== 'open';
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`ev:yes:${e.id}`).setLabel('Participar').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(off),
    new ButtonBuilder().setCustomId(`ev:maybe:${e.id}`).setLabel('Talvez').setEmoji('🤔').setStyle(ButtonStyle.Secondary).setDisabled(off),
    new ButtonBuilder().setCustomId(`ev:no:${e.id}`).setLabel('Sair').setEmoji('❌').setStyle(ButtonStyle.Danger).setDisabled(off),
  );
  return { embeds: [embed], components: [row] };
}

async function refresh(guild, e) {
  if (!e?.message_id) return;
  const channel = guild.channels.cache.get(e.channel_id);
  const msg = channel?.isTextBased() ? await channel.messages.fetch(e.message_id).catch(() => null) : null;
  if (msg) await msg.edit(buildMessage(e)).catch(() => null);
}

const pending = new Map();
function scheduleRefresh(guild, id) {
  if (pending.has(id)) return;
  const t = setTimeout(() => { pending.delete(id); refresh(guild, repo.find(id)).catch(() => null); }, 3000);
  t.unref?.();
  pending.set(id, t);
}

/** data: { channel_id, title, description, location, image, starts_at, slots, role_id } */
async function create(guild, data, host) {
  const channel = guild.channels.cache.get(data.channel_id);
  if (!channel?.isTextBased()) throw new Error('Canal inválido ou inacessível.');
  const title = String(data.title || '').trim().slice(0, 200);
  if (title.length < 3) throw new Error('Dê um nome para o evento.');
  const startsAt = Number(data.starts_at);
  if (!startsAt || startsAt < Date.now() + 60_000) throw new Error('A data do evento precisa ser no futuro.');
  if (startsAt > Date.now() + 365 * 86_400_000) throw new Error('A data do evento pode ser no máximo daqui a 1 ano.');
  if (data.role_id) {
    const role = guild.roles.cache.get(data.role_id);
    if (!role || !role.editable) throw new Error('O bot não consegue dar esse cargo. Coloque o cargo do bot acima dele.');
  }
  const e = repo.create({
    guild_id: guild.id, channel_id: channel.id, title, description: String(data.description || '').trim().slice(0, 2000) || null,
    location: String(data.location || '').trim().slice(0, 200) || null, image: String(data.image || '').trim().slice(0, 500) || null,
    starts_at: startsAt, slots: Math.max(0, Math.min(1000, Number(data.slots) || 0)), role_id: data.role_id || null, host_id: host?.id, host_tag: host?.tag,
  });
  const cfg = settings.get(guild.id, 'events');
  try {
    const msg = await channel.send({ content: cfg.pingRole ? `<@&${cfg.pingRole}>` : undefined, ...buildMessage(e), allowedMentions: { roles: cfg.pingRole ? [cfg.pingRole] : [] } });
    repo.setMessage(e.id, msg.id);
    e.message_id = msg.id;
    e.url = msg.url;
  } catch (err) {
    repo.remove(e.id);
    throw new Error(`Não consegui enviar o evento em #${channel.name}: ${err.message}`);
  }
  bus.realtime(guild.id, 'event:update', { id: e.id });
  return e;
}

async function setRole(member, e, give) {
  if (!e.role_id || !member) return;
  const has = member.roles.cache.has(e.role_id);
  if (give && !has) await member.roles.add(e.role_id, `Evento #${e.id}`).catch(() => null);
  if (!give && has) await member.roles.remove(e.role_id, `Evento #${e.id}`).catch(() => null);
}

async function handleRsvp(interaction, choice, id) {
  const reply = (embed) => interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  const e = repo.find(Number(id));
  if (!e || e.guild_id !== interaction.guildId) return reply(quick.error('Evento não encontrado.'));
  if (e.status !== 'open') return reply(quick.error('As inscrições deste evento estão fechadas.'));
  const cfg = settings.get(interaction.guildId, 'events');
  if (cfg.allowedRoles.length && !hasAnyRole(interaction.member, cfg.allowedRoles)) return reply(quick.error('Você não tem o cargo necessário para se inscrever.'));
  const current = repo.rsvpOf(e.id, interaction.user.id);
  if (choice === 'no') {
    if (!current) return reply(quick.info('Você não estava inscrito neste evento.'));
    repo.rsvp(e.id, interaction.user.id, null, null);
    await setRole(interaction.member, e, false);
  } else {
    if (current === choice) return reply(quick.info(choice === 'yes' ? 'Você já está confirmado. Para sair, clique em **Sair**.' : 'Você já marcou **Talvez**.'));
    if (choice === 'yes' && e.slots) {
      const yes = repo.attendees(e.id).filter((a) => a.status === 'yes').length;
      if (yes >= e.slots) return reply(quick.warning('As vagas acabaram. Você pode marcar **Talvez** para ficar na espera.'));
    }
    repo.rsvp(e.id, interaction.user.id, interaction.user.tag || interaction.user.username, choice);
    await setRole(interaction.member, e, choice === 'yes');
  }
  scheduleRefresh(interaction.guild, e.id);
  bus.realtime(interaction.guildId, 'event:update', { id: e.id });
  const ts = Math.floor(e.starts_at / 1000);
  return reply(choice === 'yes' ? quick.success(`Presença confirmada em **${e.title}**! Começa <t:${ts}:R>.`)
    : choice === 'maybe' ? quick.info(`Marcado como **Talvez** em **${e.title}**.`) : quick.info(`Você saiu do evento **${e.title}**.`));
}

async function setStatus(guild, id, status) {
  const e = repo.find(Number(id));
  if (!e || e.guild_id !== guild.id) throw new Error('Evento não encontrado.');
  if (e.status === 'ended' || e.status === 'cancelled') throw new Error('Este evento já terminou.');
  if (e.status === status) return e;
  repo.setStatus(e.id, status);
  const done = repo.find(e.id);
  await refresh(guild, done);
  const cfg = settings.get(guild.id, 'events');
  if ((status === 'ended' || status === 'cancelled') && e.role_id && cfg.removeRoleAtEnd) {
    for (const a of repo.attendees(e.id)) await setRole(await guild.members.fetch(a.user_id).catch(() => null), e, false);
  }
  if (status === 'cancelled') {
    const channel = guild.channels.cache.get(e.channel_id);
    const yes = repo.attendees(e.id).filter((a) => a.status === 'yes').map((a) => a.user_id);
    if (channel?.isTextBased()) {
      await channel.send({ content: `❌ O evento **${e.title}** foi cancelado.${yes.length ? `\n${yes.slice(0, 80).map((u) => `<@${u}>`).join(' ')}` : ''}`, allowedMentions: { users: yes.slice(0, 80) } }).catch(() => null);
    }
  }
  bus.realtime(guild.id, 'event:update', { id: e.id });
  return done;
}

async function remove(guild, id) {
  const e = repo.find(Number(id));
  if (!e || e.guild_id !== guild.id) throw new Error('Evento não encontrado.');
  const channel = guild.channels.cache.get(e.channel_id);
  const msg = channel?.isTextBased() && e.message_id ? await channel.messages.fetch(e.message_id).catch(() => null) : null;
  await msg?.delete().catch(() => null);
  repo.remove(e.id);
  bus.realtime(guild.id, 'event:update', { id: e.id });
}

async function remind(guild, e) {
  repo.markReminded(e.id);
  const yes = repo.attendees(e.id).filter((a) => a.status === 'yes').map((a) => a.user_id);
  const channel = guild.channels.cache.get(e.channel_id);
  if (!channel?.isTextBased()) return;
  const ts = Math.floor(e.starts_at / 1000);
  const head = `⏰ O evento **${e.title}** começa <t:${ts}:R>!`;
  if (!yes.length) { await channel.send({ content: head, allowedMentions: { parse: [] } }).catch(() => null); return; }
  for (let i = 0; i < yes.length; i += 80) {
    const chunk = yes.slice(i, i + 80);
    await channel.send({ content: `${i === 0 ? `${head}\n` : ''}${chunk.map((u) => `<@${u}>`).join(' ')}`, allowedMentions: { users: chunk },
      reply: i === 0 && e.message_id ? { messageReference: e.message_id, failIfNotExists: false } : undefined }).catch(() => null);
  }
  if (settings.get(guild.id, 'events').dmReminder) {
    for (const u of yes.slice(0, 100)) {
      const user = await guild.client.users.fetch(u).catch(() => null);
      await user?.send(`${head}\nServidor: **${guild.name}**`).catch(() => null);
    }
  }
}

/** Lembretes antes do evento e encerramento quando começa (agendador). */
async function processDue(findGuild) {
  const now = Date.now();
  const cache = new Map();
  for (const e of repo.toRemind(now, 6 * 3600_000)) {
    const guild = findGuild(e.guild_id);
    if (!guild) continue;
    if (!cache.has(e.guild_id)) cache.set(e.guild_id, settings.get(e.guild_id, 'events'));
    const minutes = cache.get(e.guild_id).reminderMinutes;
    if (!minutes || e.starts_at - now > minutes * 60_000) continue;
    await remind(guild, e).catch((err) => logger.warn(`Lembrete do evento #${e.id}: ${err.message}`));
  }
  for (const e of repo.toEnd(now)) {
    const guild = findGuild(e.guild_id);
    if (!guild) continue;
    await setStatus(guild, e.id, 'ended').catch((err) => logger.warn(`Evento #${e.id}: ${err.message}`));
  }
}

module.exports = { create, setStatus, remove, handleRsvp, processDue, canManage, buildMessage };
