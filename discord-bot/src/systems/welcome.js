'use strict';

const settings = require('../services/settingsService');
const { buildMessage } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const logger = require('../utils/logger')('welcome');

async function sendTo(guild, channelId, payload, ctx) {
  const channel = channelId ? guild.channels.cache.get(channelId) : null;
  if (!channel?.isTextBased()) return;
  await channel.send(buildMessage(payload, ctx)).catch((err) => logger.warn(`Falha ao enviar mensagem em #${channel.name}: ${err.message}`));
}

async function onJoin(member, invite = null) {
  if (!settings.isEnabled(member.guild.id, 'welcome')) return;
  const cfg = settings.get(member.guild.id, 'welcome');
  const inviteStats = invite?.inviterId ? require('../database/repositories/voiceInvites').inviteJoins.statsOf(member.guild.id, invite.inviterId) : null;
  const ctx = buildContext({ member, guild: member.guild, extra: {
    inviter: invite?.inviterId ? `<@${invite.inviterId}>` : (invite?.vanity ? 'link do servidor' : 'alguém'),
    'inviter.name': invite?.inviterTag || (invite?.vanity ? 'link do servidor' : 'alguém'),
    invites: inviteStats ? inviteStats.valid : 0,
  } });
  await sendTo(member.guild, cfg.joinChannel, cfg.joinMessage, ctx);
  if (cfg.dmEnabled && !member.user.bot) {
    await member.send(buildMessage(cfg.dmMessage, ctx)).catch(() => null); // user may have DMs closed
  }
}

async function onLeave(member) {
  if (!settings.isEnabled(member.guild.id, 'welcome')) return;
  const cfg = settings.get(member.guild.id, 'welcome');
  await sendTo(member.guild, cfg.leaveChannel, cfg.leaveMessage, buildContext({ member, guild: member.guild }));
}

module.exports = { onJoin, onLeave };
