'use strict';

const { reminders: repo } = require('../database/repositories/community');
const logger = require('../utils/logger')('lembretes');

/** Lembretes: avisa no canal onde foi pedido (ou no privado, se o canal sumiu). */
async function tick(findGuild, client) {
  for (const r of repo.due(Date.now())) {
    repo.remove(r.id);
    const text = `⏰ <@${r.user_id}>, lembrete: ${r.text}`.slice(0, 2000);
    const guild = findGuild(r.guild_id);
    const channel = guild?.channels.cache.get(r.channel_id);
    const sent = channel?.isTextBased() && await channel.send({ content: text, allowedMentions: { users: [r.user_id] } }).then(() => true).catch(() => false);
    if (!sent) {
      const user = await (guild?.client || client).users.fetch(r.user_id).catch(() => null);
      await user?.send(`⏰ Lembrete${guild ? ` (${guild.name})` : ''}: ${r.text}`.slice(0, 2000)).catch((err) => logger.warn(err.message));
    }
  }
}

module.exports = { tick };
