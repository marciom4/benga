'use strict';

const { PermissionFlagsBits, ChannelType } = require('discord.js');
const oauth = require('../services/discordOAuth');
const { getAccess } = require('../services/accessService');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const ticketsRepo = require('../database/repositories/tickets');
const { registrations } = require('../database/repositories/registrations');
const suggestionsRepo = require('../database/repositories/suggestions');
const { cases } = require('../database/repositories/moderation');
const { eventLogs } = require('../database/repositories/logs');
const { accessToken, simplifyGuilds } = require('./authController');
const { DASHBOARD_MODULES, FEATURE_MODULES, LOG_TYPES, LANGUAGES } = require('../config/constants');
const { HttpError } = require('../utils/httpError');
const { findGuild } = require('../bot/registry');

const MANAGE = BigInt(PermissionFlagsBits.ManageGuild) | BigInt(PermissionFlagsBits.Administrator);
const iconUrl = (g) => (g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128` : null);

async function list(req, res) {
  if (req.session.client) {
    const portal = require('../services/clientAccounts').portal(req.session.client.id);
    const guilds = portal.active ? portal.guilds.map((g) => ({ ...g, botPresent: true, full: true })) : [];
    return res.json({ guilds, fetchedAt: Date.now() });
  }
  const client = req.app.get('client');
  if (req.session.admin) {
    // Dono com usuário e senha: todos os servidores de todos os bots.
    const registry = require('../bot/registry');
    const seen = new Map();
    for (const c of (registry.all().length ? registry.all() : [client])) for (const g of c.guilds.cache.values()) if (!seen.has(g.id)) seen.set(g.id, g);
    const guilds = [...seen.values()].map((g) => ({ id: g.id, name: g.name, icon: g.iconURL({ size: 128 }), botPresent: true, full: true, memberCount: g.memberCount }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return res.json({ guilds, fetchedAt: Date.now() });
  }
  const userGuilds = req.session.guilds || [];
  const result = await Promise.all(userGuilds.map(async (g) => {
    const found = findGuild(g.id) || client.guilds.cache.get(g.id);
    const botPresent = !!found;
    const canManage = g.owner || (BigInt(g.permissions) & MANAGE) !== 0n;
    if (!botPresent) {
      return canManage ? { id: g.id, name: g.name, icon: iconUrl(g), botPresent: false, inviteUrl: oauth.botInviteUrl(g.id) } : null;
    }
    const access = await getAccess(client, g.id, req.session.user.id);
    if (!access) return null;
    const guild = found;
    return { id: g.id, name: guild.name, icon: guild.iconURL({ size: 128 }), botPresent: true, full: access.full, memberCount: guild.memberCount };
  }));
  const guilds = result.filter(Boolean).sort((a, b) => Number(b.botPresent) - Number(a.botPresent) || a.name.localeCompare(b.name));
  res.json({ guilds, fetchedAt: req.session.guildsFetchedAt });
}

async function refresh(req, res) {
  if (req.session.admin || req.session.client) return list(req, res);
  const token = await accessToken(req).catch(() => null);
  if (!token) throw new HttpError(401, 'Sessão expirada. Faça login novamente.');
  req.session.guilds = simplifyGuilds(await oauth.fetchGuilds(token));
  req.session.guildsFetchedAt = Date.now();
  return list(req, res);
}

function info(req, res) {
  const g = req.guild;
  res.json({
    id: g.id,
    name: g.name,
    icon: g.iconURL({ size: 128 }),
    memberCount: g.memberCount,
    ownerId: g.ownerId,
    access: { full: req.access.full, modules: req.access.modules },
    features: settings.get(g.id, 'modules'),
    timezone: settings.get(g.id, 'general').timezone,
    meta: { dashboardModules: DASHBOARD_MODULES, featureModules: Object.fromEntries(Object.entries(FEATURE_MODULES).filter(([k]) => require('../services/plans').featureAllowed(g.id, k))), logTypes: LOG_TYPES, languages: LANGUAGES },
    botPermissions: g.members.me.permissions.toArray(),
  });
}

function channels(req, res) {
  const me = req.guild.members.me;
  const list = req.guild.channels.cache
    .filter((c) => !c.isThread())
    .sort((a, b) => (a.rawPosition ?? 0) - (b.rawPosition ?? 0))
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      kind: c.type === ChannelType.GuildCategory ? 'category' : (c.isTextBased() ? 'text' : 'other'),
      parentId: c.parentId,
      position: c.rawPosition,
      canSend: c.isTextBased() ? !!c.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]) : false,
    }));
  res.json(list);
}

function roles(req, res) {
  const me = req.guild.members.me;
  const list = req.guild.roles.cache
    .filter((r) => r.id !== req.guild.id)
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: r.hexColor,
      position: r.position,
      managed: r.managed,
      manageable: !r.managed && me.roles.highest.comparePositionTo(r) > 0,
    }));
  res.json(list);
}

async function members(req, res) {
  const q = String(req.query.q || '').trim().slice(0, 32);
  let found;
  if (/^\d{15,25}$/.test(q)) {
    const m = await req.guild.members.fetch(q).catch(() => null);
    found = m ? [m] : [];
  } else if (q.length >= 2) {
    found = [...(await req.guild.members.search({ query: q, limit: 15 })).values()];
  } else {
    found = [];
  }
  res.json(found.map((m) => ({
    id: m.id, username: m.user.username, displayName: m.displayName, avatar: m.user.displayAvatarURL({ size: 64 }), bot: m.user.bot,
  })));
}

function emojis(req, res) {
  res.json(req.guild.emojis.cache.map((e) => ({ id: e.id, name: e.name, animated: e.animated, url: e.imageURL({ size: 64 }), code: `<${e.animated ? 'a' : ''}:${e.name}:${e.id}>` })));
}

function overview(req, res) {
  const g = req.guild;
  const tz = settings.get(g.id, 'general').timezone;
  const has = (m) => req.access.modules.includes(m);
  const data = {
    guild: { name: g.name, memberCount: g.memberCount, channels: g.channels.cache.size, roles: g.roles.cache.size - 1, boosts: g.premiumSubscriptionCount || 0, createdAt: g.createdTimestamp },
    totals: stats.totals(g.id),
    series: stats.series(g.id, 14, tz),
    features: settings.get(g.id, 'modules'),
    timezone: settings.get(g.id, 'general').timezone,
  };
  if (has('tickets')) data.tickets = ticketsRepo.tickets.stats(g.id);
  if (has('registration')) data.registrations = registrations.counts(g.id);
  if (has('suggestions')) data.suggestions = suggestionsRepo.counts(g.id);
  if (has('moderation')) data.moderation = cases.countsByAction(g.id);
  if (has('logs')) data.recentLogs = eventLogs.list(g.id, { limit: 8 }).rows.map((r) => ({ id: r.id, type: r.type, summary: r.summary, created_at: r.created_at }));
  res.json(data);
}

module.exports = { list, refresh, info, channels, roles, members, emojis, overview };
