'use strict';

const { PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const { inviteJoins } = require('../database/repositories/voiceInvites');
const logger = require('../utils/logger')('convites');

/**
 * Rastreio de convites: guarda quantas vezes cada convite foi usado e, quando alguém entra,
 * descobre qual convite subiu.
 */
const cache = new Map(); // guildId → Map(code → { uses, inviterId, inviterTag, maxUses })
const queues = new Map(); // guildId → Promise (uma entrada por vez)

const canTrack = (guild) => guild.members.me?.permissions.has(PermissionFlagsBits.ManageGuild);

function snapshot(invites) {
  const map = new Map();
  for (const inv of invites.values()) map.set(inv.code, { uses: inv.uses || 0, inviterId: inv.inviter?.id || inv.inviterId || null, inviterTag: inv.inviter?.username || null, maxUses: inv.maxUses || 0 });
  return map;
}

async function loadGuild(guild) {
  if (!canTrack(guild)) return;
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return;
  const map = snapshot(invites);
  if (guild.vanityURLCode) {
    const vanity = await guild.fetchVanityData().catch(() => null);
    if (vanity) map.set(guild.vanityURLCode, { uses: vanity.uses || 0, inviterId: null, inviterTag: null, maxUses: 0, vanity: true });
  }
  cache.set(guild.id, map);
}

function onCreate(invite) {
  if (!invite.guild) return;
  const map = cache.get(invite.guild.id) || new Map();
  map.set(invite.code, { uses: invite.uses || 0, inviterId: invite.inviter?.id || invite.inviterId || null, inviterTag: invite.inviter?.username || null, maxUses: invite.maxUses || 0 });
  cache.set(invite.guild.id, map);
}

function onDelete(invite) {
  // Mantém por alguns segundos: um convite de uso único some assim que alguém entra com ele.
  if (!invite.guild) return;
  const map = cache.get(invite.guild.id);
  const entry = map?.get(invite.code);
  if (entry) { entry.deletedAt = Date.now(); setTimeout(() => { if (map.get(invite.code)?.deletedAt) map.delete(invite.code); }, 15_000).unref?.(); }
}

async function detect(guild) {
  const before = cache.get(guild.id);
  if (!canTrack(guild)) return { reason: 'sem permissão' };
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return { reason: 'não consegui ler os convites' };
  const now = snapshot(invites);
  let found = null;
  if (before) {
    for (const [code, inv] of now) {
      const old = before.get(code);
      const prevUses = old?.uses ?? 0;
      if (inv.uses > prevUses) {
        found = { code, ...inv };
        // Duas pessoas entraram juntas: deixa o outro uso para a próxima entrada.
        if (inv.uses - prevUses > 1) now.set(code, { ...inv, uses: prevUses + 1 });
        break;
      }
    }
    if (!found) {
      // Convite que sumiu porque chegou no limite de usos.
      const gone = [...before.entries()].filter(([code, inv]) => !now.has(code) && !inv.vanity && inv.maxUses && inv.uses + 1 >= inv.maxUses);
      if (gone.length === 1) found = { code: gone[0][0], ...gone[0][1] };
    }
  }
  if (guild.vanityURLCode) {
    const vanity = await guild.fetchVanityData().catch(() => null);
    const old = before?.get(guild.vanityURLCode);
    if (vanity) {
      if (!found && old && vanity.uses > old.uses) found = { code: guild.vanityURLCode, vanity: true };
      now.set(guild.vanityURLCode, { uses: vanity.uses || 0, inviterId: null, inviterTag: null, maxUses: 0, vanity: true });
    }
  }
  cache.set(guild.id, now);
  if (!before) return { reason: 'convites ainda carregando' };
  return found ? { found } : { reason: 'desconhecido' };
}

/** Descobre quem convidou e grava. Devolve { inviterId, inviterTag, code, vanity, fake } ou null. */
async function onJoin(member) {
  const { guild } = member;
  if (!settings.isEnabled(guild.id, 'invites')) return null;
  const prev = queues.get(guild.id) || Promise.resolve();
  const run = prev.then(async () => {
    const { found } = await detect(guild).catch((err) => { logger.warn(err.message); return {}; });
    const cfg = settings.get(guild.id, 'invites');
    const fake = cfg.fakeAccountDays > 0 && Date.now() - member.user.createdTimestamp < cfg.fakeAccountDays * 86_400_000;
    const inviterId = found?.inviterId && found.inviterId !== member.id ? found.inviterId : null;
    let inviterTag = found?.inviterTag || null;
    if (inviterId && !inviterTag) inviterTag = (await guild.client.users.fetch(inviterId).catch(() => null))?.username || null;
    inviteJoins.record({
      guild_id: guild.id, user_id: member.id, user_tag: member.user.username, inviter_id: inviterId, inviter_tag: inviterTag,
      code: found ? (found.vanity ? 'vanity' : found.code) : null, fake: fake ? 1 : 0,
    });
    return { inviterId, inviterTag, code: found?.code || null, vanity: !!found?.vanity, fake };
  });
  queues.set(guild.id, run.catch(() => null));
  return run.catch(() => null);
}

function onLeave(member) {
  if (!settings.isEnabled(member.guild.id, 'invites')) return null;
  return inviteJoins.markLeft(member.guild.id, member.id);
}

function describe(info) {
  if (!info) return null;
  if (info.inviterId) return `<@${info.inviterId}> (convite \`${info.code}\`)${info.fake ? ' ⚠️ conta nova' : ''}`;
  if (info.vanity) return 'Link personalizado do servidor';
  return 'Não deu para saber';
}

module.exports = { loadGuild, onCreate, onDelete, onJoin, onLeave, describe, _cache: cache };
