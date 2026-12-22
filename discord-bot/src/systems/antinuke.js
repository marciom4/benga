'use strict';

const { AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const { alert, ACTION_LABEL } = require('./protection');
const logger = require('../utils/logger')('antinuke');

/**
 * Anti-nuke: se alguém (mesmo admin) apagar canais/cargos, banir ou expulsar em massa, o bot
 * tira os cargos dessa pessoa (ou expulsa/bane) e avisa. Também pode barrar bots adicionados
 * por quem não está na lista de confiança.
 */

const WATCH = {
  channelDelete: { setting: 'watchChannelDelete', audit: AuditLogEvent.ChannelDelete, label: 'apagou canais' },
  channelCreate: { setting: 'watchChannelCreate', audit: AuditLogEvent.ChannelCreate, label: 'criou canais' },
  roleDelete: { setting: 'watchRoleDelete', audit: AuditLogEvent.RoleDelete, label: 'apagou cargos' },
  ban: { setting: 'watchBans', audit: AuditLogEvent.MemberBanAdd, label: 'baniu membros' },
  kick: { setting: 'watchKicks', audit: AuditLogEvent.MemberKick, label: 'expulsou membros' },
  webhook: { setting: 'watchWebhooks', audit: AuditLogEvent.WebhookCreate, label: 'criou webhooks' },
  dangerous: { setting: 'watchDangerousPerms', audit: null, label: 'deu permissões perigosas' },
};

const DANGEROUS = [
  PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ManageWebhooks,
];

const actions = new Map(); // `${guildId}:${userId}` → [timestamps]
const punished = new Map(); // `${guildId}:${userId}` → timestamp (evita punir várias vezes)

function trusted(guild, userId, cfg) {
  return userId === guild.ownerId || userId === guild.client.user.id || cfg.whitelist.includes(userId);
}

/** Descobre quem fez a ação pelo registro de auditoria (precisa da permissão Ver registro de auditoria). */
async function executorOf(guild, type, targetId) {
  const logsData = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
  const entry = logsData?.entries.find((e) => (!targetId || e.targetId === targetId) && Date.now() - e.createdTimestamp < 15_000);
  return entry?.executor || null;
}

async function punishExecutor(guild, userId, cfg, reason) {
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return 'não está mais no servidor';
  if (cfg.punishment === 'ban') return member.ban({ reason }).then(() => 'banido').catch((e) => `falhou: ${e.message}`);
  if (cfg.punishment === 'kick') return member.kick(reason).then(() => 'expulso').catch((e) => `falhou: ${e.message}`);
  // strip: tira todos os cargos que o bot consegue tirar (de preferência os perigosos).
  const removable = member.roles.cache.filter((r) => r.id !== guild.id && r.editable && !r.managed);
  if (!removable.size) return 'nenhum cargo que o bot consiga tirar (o cargo do bot precisa estar acima)';
  return member.roles.remove(removable, reason).then(() => `${removable.size} cargo(s) removidos`).catch((e) => `falhou: ${e.message}`);
}

/**
 * Registra uma ação e pune se passar do limite.
 * kind: channelDelete | channelCreate | roleDelete | ban | kick | webhook
 */
async function record(guild, kind, targetId = null, targetName = '', knownExecutor = null) {
  if (!guild || !settings.isEnabled(guild.id, 'antinuke')) return null;
  const cfg = settings.get(guild.id, 'antinuke');
  const watch = WATCH[kind];
  if (!watch || !cfg[watch.setting]) return null;
  const executor = knownExecutor || (watch.audit ? await executorOf(guild, watch.audit, targetId) : null);
  if (!executor || trusted(guild, executor.id, cfg)) return null;

  const key = `${guild.id}:${executor.id}`;
  const now = Date.now();
  const list = (actions.get(key) || []).filter((t) => t > now - cfg.seconds * 1000);
  list.push(now);
  actions.set(key, list);
  if (list.length < cfg.limit) return null;
  if (punished.get(key) > now - 60_000) return null;
  punished.set(key, now);
  actions.delete(key);

  const result = await punishExecutor(guild, executor.id, cfg, `Anti-nuke: ${watch.label} em massa`);
  await alert(guild, {
    channelId: cfg.alertChannel,
    title: '🛡️ Anti-nuke acionado',
    description: `<@${executor.id}> (${executor.username}) ${watch.label} ${list.length}x em ${cfg.seconds}s.`,
    fields: [
      { name: 'Punição', value: `${ACTION_LABEL[cfg.punishment]}: ${result}`, inline: true },
      targetName ? { name: 'Último alvo', value: String(targetName).slice(0, 200), inline: true } : null,
      { name: 'O que fazer', value: 'Confira o registro de auditoria do servidor. Se for alguém de confiança, coloque na lista de confiança do anti-nuke.' },
    ].filter(Boolean),
    targetId: executor.id,
    data: { kind, executor: executor.id },
  });
  logger.warn(`Anti-nuke em ${guild.name}: ${executor.username} ${watch.label} (${result})`);
  return result;
}

/** Bot adicionado por quem não é de confiança → expulsa o bot. Devolve true se barrou. */
async function onBotJoin(member) {
  const { guild } = member;
  if (!member.user.bot || !settings.isEnabled(guild.id, 'antinuke')) return false;
  const cfg = settings.get(guild.id, 'antinuke');
  if (!cfg.blockBots) return false;
  const executor = await executorOf(guild, AuditLogEvent.BotAdd, member.id);
  if (!executor || trusted(guild, executor.id, cfg)) return false;
  await member.kick('Anti-nuke: bot adicionado por quem não está na lista de confiança').catch(() => null);
  await alert(guild, {
    channelId: cfg.alertChannel,
    title: '🤖 Bot barrado',
    description: `<@${executor.id}> adicionou o bot **${member.user.username}**, mas não está na lista de confiança do anti-nuke. O bot foi expulso.`,
    targetId: member.id,
    color: 0xf97316,
  });
  return true;
}

const dangerousRole = (role) => DANGEROUS.some((p) => role.permissions.has(p));
const dangerousIn = (perms) => DANGEROUS.filter((p) => perms.has(p));
const PERM_NAME = {
  [PermissionFlagsBits.Administrator]: 'Administrador', [PermissionFlagsBits.ManageGuild]: 'Gerenciar servidor',
  [PermissionFlagsBits.ManageChannels]: 'Gerenciar canais', [PermissionFlagsBits.ManageRoles]: 'Gerenciar cargos',
  [PermissionFlagsBits.BanMembers]: 'Banir', [PermissionFlagsBits.KickMembers]: 'Expulsar', [PermissionFlagsBits.ManageWebhooks]: 'Gerenciar webhooks',
};

/**
 * Alguém fora da lista de confiança deu permissão perigosa a um cargo (ex.: Administrador para @everyone):
 * o bot desfaz na hora e avisa.
 */
async function onRoleUpdate(before, after) {
  const { guild } = after;
  if (!settings.isEnabled(guild.id, 'antinuke')) return false;
  const cfg = settings.get(guild.id, 'antinuke');
  if (!cfg.watchDangerousPerms) return false;
  const gained = dangerousIn(after.permissions).filter((p) => !before.permissions.has(p));
  if (!gained.length) return false;
  const executor = await executorOf(guild, AuditLogEvent.RoleUpdate, after.id);
  if (!executor || trusted(guild, executor.id, cfg)) return false;
  const reverted = after.editable
    ? await after.setPermissions(before.permissions, 'Anti-nuke: permissão perigosa dada por quem não é de confiança').then(() => true).catch(() => false)
    : false;
  await alert(guild, {
    channelId: cfg.alertChannel,
    title: '🛡️ Permissão perigosa barrada',
    description: `<@${executor.id}> deu **${gained.map((p) => PERM_NAME[p]).join(', ')}** ao cargo **@${after.name}**.`,
    fields: [
      { name: 'O que o bot fez', value: reverted ? 'Desfez a mudança.' : 'Não conseguiu desfazer: o cargo do bot precisa ficar acima desse cargo.' },
      { name: 'Se foi de propósito', value: 'Coloque a pessoa na lista de confiança do anti-nuke e faça de novo.' },
    ],
    targetId: executor.id,
    data: { kind: 'dangerousRole', role: after.id, executor: executor.id },
  });
  await record(guild, 'dangerous', after.id, `@${after.name}`, executor).catch(() => null);
  return true;
}

/** Alguém fora da lista de confiança deu a um membro um cargo com permissão perigosa: o bot tira o cargo. */
async function onMemberRolesAdded(member, added) {
  const { guild } = member;
  if (!settings.isEnabled(guild.id, 'antinuke')) return false;
  const cfg = settings.get(guild.id, 'antinuke');
  if (!cfg.watchDangerousPerms) return false;
  const risky = added.filter((r) => dangerousRole(r));
  if (!risky.size) return false;
  const executor = await executorOf(guild, AuditLogEvent.MemberRoleUpdate, member.id);
  if (!executor || trusted(guild, executor.id, cfg)) return false;
  const removable = risky.filter((r) => r.editable);
  const ok = removable.size ? await member.roles.remove(removable, 'Anti-nuke: cargo perigoso dado por quem não é de confiança').then(() => true).catch(() => false) : false;
  await alert(guild, {
    channelId: cfg.alertChannel,
    title: '🛡️ Cargo perigoso barrado',
    description: `<@${executor.id}> deu ${risky.map((r) => `**@${r.name}**`).join(', ')} para <@${member.id}>.`,
    fields: [
      { name: 'O que o bot fez', value: ok ? 'Tirou o cargo de novo.' : 'Não conseguiu tirar: o cargo do bot precisa ficar acima desse cargo.' },
      { name: 'Se foi de propósito', value: 'Coloque quem deu o cargo na lista de confiança do anti-nuke e dê de novo.' },
    ],
    targetId: member.id,
    data: { kind: 'dangerousMemberRole', executor: executor.id },
  });
  await record(guild, 'dangerous', member.id, member.user.username, executor).catch(() => null);
  return true;
}

module.exports = { record, onBotJoin, onRoleUpdate, onMemberRolesAdded, dangerousRole, _actions: actions };
