'use strict';

const { PermissionFlagsBits, ChannelType } = require('discord.js');
const { sent, announcements, scheduled } = require('../database/repositories/messages');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const { buildMessage } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const logger = require('../utils/logger')('messages');

const SENDABLE_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.GuildVoice];

function resolveChannel(guild, channelId) {
  const channel = guild.channels.cache.get(channelId);
  if (!channel || !SENDABLE_TYPES.includes(channel.type)) throw new Error('Canal inválido ou não é um canal de texto.');
  const perms = channel.permissionsFor(guild.members.me);
  if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
    throw new Error(`O bot não tem permissão para enviar mensagens em #${channel.name}.`);
  }
  if (!perms.has(PermissionFlagsBits.EmbedLinks)) throw new Error(`O bot precisa da permissão "Inserir links" em #${channel.name}.`);
  return channel;
}

/** Sends a payload to a channel and records it so it can be edited later. */
async function send(guild, channelId, payload, { authorId = null, mention = null, source = 'message' } = {}) {
  const channel = resolveChannel(guild, channelId);
  const options = buildMessage(payload, buildContext({ guild, channel }), { mention });
  const msg = await channel.send(options);
  sent.insert({ guild_id: guild.id, channel_id: channel.id, message_id: msg.id, payload, source, author_id: authorId });
  bus.realtime(guild.id, 'message:sent', { channel: channel.name, messageId: msg.id });
  return msg;
}

/** Edits a message previously sent by the bot. */
async function edit(guild, channelId, messageId, payload) {
  const channel = resolveChannel(guild, channelId);
  const msg = await channel.messages.fetch(messageId).catch(() => null);
  if (!msg) throw new Error('Mensagem não encontrada.');
  if (msg.author.id !== guild.client.user.id) throw new Error('Só é possível editar mensagens enviadas pelo próprio bot.');
  const options = buildMessage(payload, buildContext({ guild, channel }));
  delete options.allowedMentions;
  if (!options.content) options.content = '';
  await msg.edit(options);
  const record = sent.findByMessage(guild.id, messageId);
  if (record) sent.update(record.id, payload);
  else sent.insert({ guild_id: guild.id, channel_id: channel.id, message_id: msg.id, payload, source: 'message' });
  return msg;
}

/** Converts an existing bot message to the editor payload format. */
async function loadBotMessage(guild, channelId, messageId) {
  const channel = resolveChannel(guild, channelId);
  const msg = await channel.messages.fetch(messageId).catch(() => null);
  if (!msg) throw new Error('Mensagem não encontrada.');
  if (msg.author.id !== guild.client.user.id) throw new Error('Esta mensagem não foi enviada pelo bot.');
  const stored = sent.findByMessage(guild.id, messageId);
  if (stored) return { payload: stored.payload, channel_id: channel.id, message_id: msg.id };
  const toHex = (n) => (typeof n === 'number' ? `#${n.toString(16).padStart(6, '0')}` : undefined);
  const payload = {
    content: msg.content || (msg.embeds.length ? '' : require('../utils/embedStyle').messageText(msg)).slice(0, 2000),
    embeds: msg.embeds.map((e) => ({
      title: e.title || undefined,
      url: e.url || undefined,
      description: e.description || undefined,
      color: toHex(e.color),
      author: e.author ? { name: e.author.name, icon_url: e.author.iconURL || undefined, url: e.author.url || undefined } : undefined,
      thumbnail: e.thumbnail?.url,
      image: e.image?.url,
      footer: e.footer ? { text: e.footer.text, icon_url: e.footer.iconURL || undefined } : undefined,
      timestamp: !!e.timestamp,
      fields: e.fields.map((f) => ({ name: f.name, value: f.value, inline: !!f.inline })),
    })),
    buttons: msg.components.flatMap((row) => row.components)
      .filter((c) => c.url)
      .map((c) => ({ label: c.label, url: c.url, emoji: c.emoji ? (c.emoji.id ? `<${c.emoji.animated ? 'a' : ''}:${c.emoji.name}:${c.emoji.id}>` : c.emoji.name) : undefined })),
  };
  return { payload, channel_id: channel.id, message_id: msg.id };
}

/** Sends a DM to a guild member — only when enabled for the server. */
async function sendDirect(guild, userId, payload) {
  if (!settings.get(guild.id, 'messages').allowDirectMessages) {
    throw new Error('Mensagens privadas estão desativadas nas configurações deste servidor.');
  }
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) throw new Error('O usuário não é membro deste servidor.');
  if (member.user.bot) throw new Error('Não é possível enviar mensagens privadas para bots.');
  const options = buildMessage(payload, buildContext({ member, guild }));
  options.content = `${options.content && options.content !== '​' ? `${options.content}\n\n` : ''}-# Mensagem enviada pela equipe do servidor **${guild.name}**.`;
  try {
    return await member.send(options);
  } catch {
    throw new Error('Não foi possível enviar: o usuário bloqueia mensagens privadas.');
  }
}

/** Sends an announcement to all its channels. Returns per-channel results. */
async function deliverAnnouncement(guild, ann) {
  const results = [];
  for (const channelId of ann.channel_ids) {
    try {
      const msg = await send(guild, channelId, ann.payload, { authorId: ann.author_id, mention: ann.mention, source: 'announcement' });
      results.push({ channel_id: channelId, ok: true, message_id: msg.id });
    } catch (err) {
      results.push({ channel_id: channelId, ok: false, error: err.message });
    }
  }
  const okCount = results.filter((r) => r.ok).length;
  const status = okCount === results.length ? 'sent' : okCount ? 'partial' : 'failed';
  announcements.markResult(ann.id, status, results);
  bus.realtime(guild.id, 'announcement:sent', { id: ann.id, status });
  return { status, results };
}

/** Processes scheduled messages whose time has come (called every few seconds). */
async function processScheduled(client) {
  for (const job of scheduled.due()) {
    const guild = require('../bot/registry').findGuild(job.guild_id);
    if (!guild) {
      scheduled.markRun(job.id, { status: 'failed', error: 'O bot não está mais no servidor.' });
      continue;
    }
    // Compute the next run first so a crash never sends twice.
    let nextRunAt = null;
    if (job.repeat_minutes > 0) {
      nextRunAt = job.run_at + job.repeat_minutes * 60_000;
      while (nextRunAt <= Date.now()) nextRunAt += job.repeat_minutes * 60_000;
    }
    try {
      let errors = [];
      if (job.kind === 'announcement' && job.announcement_id) {
        const ann = announcements.findById(job.announcement_id);
        if (!ann) throw new Error('Anúncio não encontrado.');
        const { results } = await deliverAnnouncement(guild, ann);
        errors = results.filter((r) => !r.ok).map((r) => r.error);
      } else {
        for (const channelId of job.channel_ids) {
          await send(guild, channelId, job.payload, { authorId: job.created_by, mention: job.mention, source: 'scheduled' })
            .catch((err) => errors.push(err.message));
        }
      }
      const failedAll = errors.length && errors.length >= job.channel_ids.length;
      scheduled.markRun(job.id, {
        status: nextRunAt ? 'pending' : (failedAll ? 'failed' : 'done'),
        nextRunAt,
        error: errors.length ? errors.join(' | ').slice(0, 500) : null,
      });
    } catch (err) {
      logger.warn(`Falha no agendamento ${job.id}: ${err.message}`);
      scheduled.markRun(job.id, { status: nextRunAt ? 'pending' : 'failed', nextRunAt, error: err.message });
    }
    bus.realtime(guild.id, 'scheduled:run', { id: job.id });
  }
}

module.exports = { send, edit, loadBotMessage, sendDirect, deliverAnnouncement, processScheduled, resolveChannel };
