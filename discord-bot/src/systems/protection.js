'use strict';

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const settings = require('../services/settingsService');
const logs = require('./logs');
const bus = require('../services/eventBus');
const logger = require('../utils/logger')('protecao');

/**
 * Peças comuns de automod, anti-raid e anti-nuke: alertas para a equipe e punições feitas pelo bot.
 */

const ACTION_LABEL = { delete: 'Apagar a mensagem', warn: 'Apagar e advertir', timeout: 'Apagar e castigar', kick: 'Apagar e expulsar', ban: 'Apagar e banir', none: 'Nada', strip: 'Tirar os cargos' };

/** Equipe nunca é afetada pelo automod: admins, moderadores e quem pode gerenciar mensagens. */
function isStaff(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator) || member.permissions.has(PermissionFlagsBits.ManageMessages) || member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  const { adminRoles, modRoles } = settings.get(member.guild.id, 'general');
  return [...adminRoles, ...modRoles].some((r) => member.roles.cache.has(r));
}

/** Registra no log "protection" e, se houver, manda um alerta no canal escolhido. */
async function alert(guild, { channelId = null, roles = [], title, description, fields = [], color = 0xdc2626, targetId = null, data = {} }) {
  await logs.log(guild, 'protection', { title, summary: description, fields, targetId, data, color }).catch(() => null);
  bus.realtime(guild.id, 'protection:event', { title, description, created_at: Date.now() });
  if (!channelId) return;
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isTextBased()) return;
  const embed = new EmbedBuilder().setColor(color).setTitle(title).setDescription(description.slice(0, 4000)).setTimestamp(new Date());
  if (fields.length) embed.addFields(fields.filter((f) => f?.value).slice(0, 25).map((f) => ({ name: String(f.name).slice(0, 256), value: String(f.value).slice(0, 1024), inline: !!f.inline })));
  await channel.send({
    content: roles.length ? roles.map((r) => `<@&${r}>`).join(' ') : undefined,
    embeds: [embed],
    allowedMentions: { roles },
  }).catch((err) => logger.warn(`Alerta não enviado em ${guild.name}: ${err.message}`));
}

/**
 * Pune um membro em nome do bot. Usa o sistema de moderação (registro de casos, DM, logs).
 * action: warn | timeout | kick | ban. Erros de hierarquia/permissão são só registrados.
 */
async function punish(guild, userId, action, reason, { timeoutMs = 10 * 60_000 } = {}) {
  if (!['warn', 'timeout', 'kick', 'ban'].includes(action)) return null;
  const moderation = require('./moderation');
  const me = guild.members.me;
  try {
    return await moderation.execute(guild, action, {
      userId,
      moderator: { id: me.id, tag: me.user.username },
      executorMember: null,
      reason,
      duration: action === 'timeout' ? timeoutMs : undefined,
      source: 'automod',
    });
  } catch (err) {
    logger.warn(`Não foi possível aplicar ${action} em ${userId} (${guild.name}): ${err.key || err.message}`);
    return null;
  }
}

module.exports = { isStaff, alert, punish, ACTION_LABEL };
