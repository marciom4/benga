'use strict';

const { ChannelType } = require('discord.js');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const { voiceTime } = require('../database/repositories/levels');
const { dayKey } = require('../utils/time');
const logger = require('../utils/logger')('voz');

/**
 * Tempo em call: a cada minuto conta quem está em canais de voz (sem estar com o som desligado)
 * e dá XP de voz para quem não está sozinho.
 */
async function tick(guilds) {
  for (const guild of guilds) {
    let tz = 'UTC';
    try { tz = settings.get(guild.id, 'general').timezone; } catch { /* padrão */ }
    const day = dayKey(Date.now(), tz);
    let counted = 0;
    for (const channel of guild.channels.cache.values()) {
      if (![ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(channel.type)) continue;
      if (channel.id === guild.afkChannelId) continue;
      const humans = channel.members.filter((m) => !m.user.bot);
      if (!humans.size) continue;
      for (const member of humans.values()) {
        const vs = member.voice;
        if (vs.selfDeaf || vs.serverDeaf) continue;
        voiceTime.add(guild.id, member.id, day, 1);
        counted++;
        if (humans.size >= 2) await require('./levels').onVoiceMinute(member, channel).catch((err) => logger.warn(`XP de voz: ${err.message}`));
      }
    }
    if (counted) stats.increment(guild.id, 'voice_minutes', counted);
  }
}

module.exports = { tick };
