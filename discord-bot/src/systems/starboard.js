'use strict';

const { EmbedBuilder } = require('discord.js');
const settings = require('../services/settingsService');
const { starboard: repo } = require('../database/repositories/community');

/**
 * Destaques: mensagens que recebem estrelas suficientes são copiadas para o canal de destaques.
 */
function sameEmoji(reaction, configured) {
  const e = reaction.emoji;
  const custom = configured.match(/<a?:\w+:(\d+)>/)?.[1] || (/^\d{15,25}$/.test(configured) ? configured : null);
  return custom ? e.id === custom : e.name === configured;
}

const pending = new Map(); // messageId → Promise (evita postar duas vezes com reações simultâneas)

async function countStars(reaction, message, cfg) {
  let count = reaction.count || 0;
  if (!cfg.selfStar && count) {
    const users = await reaction.users.fetch().catch(() => null);
    if (users?.has(message.author.id)) count -= 1;
  }
  return count;
}

function buildPost(message, count, cfg) {
  const embed = new EmbedBuilder()
    .setColor(0xf59e0b)
    .setAuthor({ name: message.member?.displayName || message.author.username, iconURL: message.author.displayAvatarURL() })
    .setDescription((message.content || '').slice(0, 4000) || null)
    .addFields({ name: 'Original', value: `[Ir para a mensagem](${message.url})` })
    .setTimestamp(message.createdAt);
  const image = message.attachments.find((a) => a.contentType?.startsWith('image/'))?.url || message.embeds.find((e) => e.image)?.image?.url;
  if (image) embed.setImage(image);
  return { content: `${cfg.emoji} **${count}** · <#${message.channelId}>`, embeds: [embed], allowedMentions: { parse: [] } };
}

async function update(reaction) {
  const message = reaction.message.partial ? await reaction.message.fetch().catch(() => null) : reaction.message;
  const guild = message?.guild;
  if (!guild || !settings.isEnabled(guild.id, 'starboard')) return;
  const cfg = settings.get(guild.id, 'starboard');
  if (!cfg.channel || !sameEmoji(reaction, cfg.emoji)) return;
  if (message.channelId === cfg.channel || cfg.ignoredChannels.includes(message.channelId) || cfg.ignoredChannels.includes(message.channel.parentId)) return;
  if (message.author.bot && !message.content && !message.attachments.size) return;
  const board = guild.channels.cache.get(cfg.channel);
  if (!board?.isTextBased()) return;

  const run = (pending.get(message.id) || Promise.resolve()).then(async () => {
    const count = await countStars(reaction, message, cfg);
    const saved = repo.find(guild.id, message.id);
    if (saved?.star_message_id) {
      const post = await board.messages.fetch(saved.star_message_id).catch(() => null);
      if (post) {
        if (count < 1) { await post.delete().catch(() => null); repo.save(guild.id, message.id, message.channelId, null, 0); return; }
        await post.edit(buildPost(message, count, cfg)).catch(() => null);
        repo.save(guild.id, message.id, message.channelId, post.id, count);
        return;
      }
    }
    if (count < cfg.threshold) { if (saved) repo.save(guild.id, message.id, message.channelId, null, count); return; }
    const post = await board.send(buildPost(message, count, cfg)).catch(() => null);
    if (post) repo.save(guild.id, message.id, message.channelId, post.id, count);
  });
  pending.set(message.id, run.catch(() => null));
  await run.catch(() => null);
  if (pending.get(message.id)) setTimeout(() => pending.delete(message.id), 10_000).unref?.();
}

module.exports = { update, sameEmoji, buildPost };
