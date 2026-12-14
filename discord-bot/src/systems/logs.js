'use strict';

const { EmbedBuilder } = require('discord.js');
const settings = require('../services/settingsService');
const { eventLogs } = require('../database/repositories/logs');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('logs');

const TYPE_COLORS = {
  memberJoin: 0x22c55e, memberLeave: 0xf97316, messageDelete: 0xef4444, messageUpdate: 0xf59e0b,
  memberRoles: 0x8b5cf6, memberNickname: 0x06b6d4, channelCreate: 0x22c55e, channelDelete: 0xef4444,
  ban: 0xb91c1c, kick: 0xea580c, warn: 0xeab308, moderation: 0x64748b, tickets: 0x22c55e,
  registration: 0x0ea5e9, forms: 0x14b8a6, suggestions: 0xec4899, admin: 0x3b82f6, protection: 0xdc2626, voice: 0x0ea5e9, invites: 0x22c55e,
};

function channelFor(guildId, type) {
  if (!settings.isEnabled(guildId, 'logs')) return null;
  const cfg = settings.get(guildId, 'logs');
  if (cfg.enabled?.[type] === false) return null;
  return cfg.channels?.[type] || null;
}

/**
 * Records an event: persists it, pushes it to the dashboard in real time and
 * sends it to the configured Discord log channel.
 * @param {import('discord.js').Guild} guild
 * @param {string} type one of LOG_TYPES
 * @param {object} entry { summary, title, fields: [{name,value,inline}], actorId, targetId, data, thumbnail, files, color }
 */
async function log(guild, type, entry) {
  if (!guild) return;
  let record;
  try {
    record = eventLogs.insert({
      guild_id: guild.id,
      type,
      actor_id: entry.actorId,
      target_id: entry.targetId,
      summary: entry.summary?.slice(0, 1000),
      data: { ...(entry.data || {}), title: entry.title || undefined, fields: (entry.fields || []).map((f) => ({ name: String(f.name).slice(0, 256), value: String(f.value).slice(0, 1024) })) },
    });
    bus.realtime(guild.id, 'log:new', { id: record.id, type, summary: record.summary, created_at: record.created_at });
  } catch (err) {
    logger.error('Falha ao gravar log no banco', err);
  }

  const channelId = channelFor(guild.id, type);
  if (!channelId) return;
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(entry.color ?? TYPE_COLORS[type] ?? 0x22c55e)
    .setTitle(entry.title || type)
    .setTimestamp(new Date());
  if (entry.summary) embed.setDescription(entry.summary.slice(0, 4000));
  if (entry.fields?.length) {
    embed.addFields(entry.fields.filter((f) => f && f.value).slice(0, 25).map((f) => ({
      name: String(f.name).slice(0, 256), value: String(f.value).slice(0, 1024), inline: !!f.inline,
    })));
  }
  if (entry.thumbnail) embed.setThumbnail(entry.thumbnail);
  if (entry.footer) embed.setFooter({ text: entry.footer });

  try {
    await channel.send({ embeds: [embed], files: entry.files || [], allowedMentions: { parse: [] } });
  } catch (err) {
    logger.warn(`Não foi possível enviar log em #${channel.name} (${guild.name}): ${err.message}`);
  }
}

module.exports = { log, channelFor, TYPE_COLORS };
