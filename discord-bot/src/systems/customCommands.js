'use strict';

const settings = require('../services/settingsService');
const { customCommands: repo } = require('../database/repositories/community');
const { buildMessage } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const logger = require('../utils/logger')('comandos-personalizados');

/**
 * Comandos personalizados e respostas automáticas.
 * - command: "!nome" (usa o prefixo do servidor) e /cmd nome
 * - exact: a mensagem é exatamente a palavra
 * - contains: a mensagem contém a palavra
 */
const cache = new Map(); // guildId → { at, list }
const cooldowns = new Map(); // `${cmdId}:${userId}` → timestamp

function listFor(guildId) {
  const c = cache.get(guildId);
  if (c && Date.now() - c.at < 60_000) return c.list;
  const list = repo.list(guildId).filter((x) => x.enabled);
  cache.set(guildId, { at: Date.now(), list });
  return list;
}
const invalidate = (guildId) => cache.delete(guildId);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const namesOf = (cmd) => [cmd.name, ...cmd.aliases];

function match(guildId, content, prefix) {
  const text = content.trim();
  const lower = text.toLowerCase();
  for (const cmd of listFor(guildId)) {
    if (cmd.trigger === 'command') {
      if (!prefix || !lower.startsWith(prefix.toLowerCase())) continue;
      const [first, ...rest] = text.slice(prefix.length).trim().split(/\s+/);
      if (first && namesOf(cmd).includes(first.toLowerCase())) return { cmd, args: rest };
    } else if (cmd.trigger === 'exact') {
      if (namesOf(cmd).includes(lower)) return { cmd, args: [] };
    } else if (namesOf(cmd).some((n) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(n)}($|[^\\p{L}\\p{N}])`, 'iu').test(text))) {
      return { cmd, args: [] };
    }
  }
  return null;
}

function allowed(cmd, member, channelId) {
  if (cmd.allowed_channels.length && !cmd.allowed_channels.includes(channelId)) return false;
  if (cmd.allowed_roles.length && !cmd.allowed_roles.some((r) => member.roles.cache.has(r))) return false;
  return true;
}

function payloadFor(cmd, { member, guild, channel, args }) {
  const extra = { args: args.join(' '), uses: cmd.uses + 1 };
  args.slice(0, 9).forEach((a, i) => { extra[`args.${i + 1}`] = a; });
  return buildMessage(cmd.response, buildContext({ member, guild, channel, extra }));
}

function onCooldown(cmd, userId) {
  const key = `${cmd.id}:${userId}`;
  const wait = cmd.trigger === 'contains' ? 30_000 : 3_000;
  if (Date.now() - (cooldowns.get(key) || 0) < wait) return true;
  cooldowns.set(key, Date.now());
  if (cooldowns.size > 5000) cooldowns.clear();
  return false;
}

/** Responde a uma mensagem se ela bater com algum comando. Devolve true se respondeu. */
async function onMessage(message) {
  if (!message.guild || message.author.bot || !message.content) return false;
  if (!settings.isEnabled(message.guild.id, 'customCommands')) return false;
  const { prefix } = settings.get(message.guild.id, 'general');
  const found = match(message.guild.id, message.content, prefix);
  if (!found || !allowed(found.cmd, message.member, message.channelId) || onCooldown(found.cmd, message.author.id)) return false;
  const { cmd, args } = found;
  const payload = { ...payloadFor(cmd, { member: message.member, guild: message.guild, channel: message.channel, args }), allowedMentions: { parse: ['users'] } };
  try {
    if (cmd.reply && !cmd.delete_trigger) await message.reply({ ...payload, allowedMentions: { ...payload.allowedMentions, repliedUser: false } });
    else await message.channel.send(payload);
    if (cmd.delete_trigger) await message.delete().catch(() => null);
    repo.used(cmd.id);
    cmd.uses += 1;
  } catch (err) {
    logger.warn(`Comando "${cmd.name}": ${err.message}`);
  }
  return true;
}

/** Usado pelo /cmd: acha pelo nome ou apelido (qualquer tipo de gatilho). */
function findByName(guildId, name) {
  const n = String(name || '').trim().toLowerCase();
  return listFor(guildId).find((c) => namesOf(c).includes(n)) || null;
}

module.exports = { onMessage, match, findByName, allowed, payloadFor, invalidate, listFor };
