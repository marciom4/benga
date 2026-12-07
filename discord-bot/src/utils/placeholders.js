'use strict';

/**
 * Replaces {placeholders} inside strings of a message payload.
 * Supported: {user} {user.name} {user.tag} {user.id} {user.avatar} {server} {server.id}
 *            {server.icon} {memberCount} {channel} and any extra key passed in `extra`.
 */
function buildContext({ user, member, guild, channel, extra = {} } = {}) {
  const u = user || member?.user;
  const ctx = {};
  if (u) {
    ctx.user = `<@${u.id}>`;
    ctx['user.mention'] = `<@${u.id}>`;
    ctx['user.name'] = member?.displayName || u.globalName || u.username;
    ctx['user.username'] = u.username;
    ctx['user.tag'] = u.tag && !u.tag.endsWith('#0') ? u.tag : u.username;
    ctx['user.id'] = u.id;
    ctx['user.avatar'] = u.displayAvatarURL?.({ size: 256, extension: 'png' }) || '';
  }
  if (guild) {
    ctx.server = guild.name;
    ctx['server.name'] = guild.name;
    ctx['server.id'] = guild.id;
    ctx['server.icon'] = guild.iconURL?.({ size: 256, extension: 'png' }) || '';
    ctx.memberCount = guild.memberCount;
  }
  if (channel) ctx.channel = `<#${channel.id}>`;
  for (const [k, v] of Object.entries(extra)) ctx[k] = v;
  return ctx;
}

function apply(str, ctx) {
  if (typeof str !== 'string' || !str.includes('{')) return str;
  return str.replace(/\{([\w.]+)\}/g, (m, key) => (ctx[key] !== undefined && ctx[key] !== null ? String(ctx[key]) : m));
}

/** Deeply applies placeholders to every string in an object. */
function applyDeep(value, ctx) {
  if (typeof value === 'string') return apply(value, ctx);
  if (Array.isArray(value)) return value.map((v) => applyDeep(v, ctx));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, applyDeep(v, ctx)]));
  }
  return value;
}

module.exports = { buildContext, apply, applyDeep };
