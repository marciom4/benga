'use strict';

const { ChannelType, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const counters = require('../systems/counters');
const { tempVoice } = require('../database/repositories/voiceInvites');
const audit = require('../services/auditService');
const { HttpError } = require('../utils/httpError');

async function status(req, res) {
  const g = req.guild;
  const me = g.members.me;
  const rooms = tempVoice.ofGuild(g.id).map((r) => {
    const ch = g.channels.cache.get(r.channel_id);
    if (!ch) return null;
    const owner = g.members.cache.get(r.owner_id);
    return { channel_id: r.channel_id, name: ch.name, owner_id: r.owner_id, owner: owner?.displayName || null, members: ch.members.filter((m) => !m.user.bot).size, created_at: r.created_at };
  }).filter(Boolean);
  const vals = await counters.values(g);
  const { items } = settings.get(g.id, 'counters');
  res.json({
    rooms,
    variables: counters.VARIABLES,
    values: vals,
    counters: items.map((i) => ({ ...i, preview: counters.render(i.template, vals), current: g.channels.cache.get(i.channelId)?.name || null })),
    perms: { ManageChannels: me.permissions.has(PermissionFlagsBits.ManageChannels), MoveMembers: me.permissions.has(PermissionFlagsBits.MoveMembers), ManageRoles: me.permissions.has(PermissionFlagsBits.ManageRoles) },
  });
}

async function refreshCounters(req, res) {
  if (!settings.isEnabled(req.guild.id, 'counters')) throw new HttpError(400, 'Ligue o módulo "Canais contadores" primeiro.');
  res.json({ results: await counters.updateGuild(req.guild, { force: true }) });
}

async function createChannel(req, res) {
  const kind = req.body?.kind;
  const g = req.guild;
  if (!g.members.me.permissions.has(PermissionFlagsBits.ManageChannels)) throw new HttpError(400, 'O bot precisa da permissão "Gerenciar canais".');
  const parent = /^\d{15,25}$/.test(req.body?.category || '') ? g.channels.cache.get(req.body.category) : null;
  let channel;
  if (kind === 'counter') {
    const template = String(req.body?.template || '👥 Membros: {members}').slice(0, 90);
    const vals = await counters.values(g);
    channel = await g.channels.create({
      name: counters.render(template, vals), type: ChannelType.GuildVoice, parent: parent?.id, position: 0,
      permissionOverwrites: [{ id: g.roles.everyone.id, deny: [PermissionFlagsBits.Connect] }, { id: g.members.me.id, allow: [PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ViewChannel] }],
      reason: `Canal contador criado pelo painel (${req.actor.tag})`,
    });
  } else if (kind === 'hub') {
    channel = await g.channels.create({ name: String(req.body?.name || '➕ Criar sala').slice(0, 100), type: ChannelType.GuildVoice, parent: parent?.id, reason: `Canal de criar sala (${req.actor.tag})` });
  } else throw new HttpError(400, 'Tipo de canal inválido.');
  audit.record({ guildId: g.id, actor: req.actor, action: 'channel.create', module: 'voice', key: kind, newValue: channel.name });
  res.status(201).json({ id: channel.id, name: channel.name });
}

async function stayStatus(req, res) {
  res.json(require('../systems/voiceStay').status(req.guild));
}

/** Força o bot a (re)entrar agora na call escolhida. */
async function stayApply(req, res) {
  const voiceStay = require('../systems/voiceStay');
  const r = voiceStay.ensure(req.guild, { force: true });
  if (r.state === 'off') throw new HttpError(400, 'Ligue o módulo e escolha a call primeiro.');
  if (r.state === 'error') throw new HttpError(400, `Não consegui entrar na call: ${r.problem}.`);
  await new Promise((ok) => setTimeout(ok, 1500));
  res.json(voiceStay.status(req.guild));
}

module.exports = { status, refreshCounters, createChannel, stayStatus, stayApply };
