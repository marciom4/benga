'use strict';

const { Client, GatewayIntentBits, Partials, Options } = require('discord.js');
const { loadEvents } = require('../handlers/eventHandler');
const { loadCommands } = require('../handlers/commandHandler');
const bus = require('../services/eventBus');
const logs = require('../systems/logs');
const { t } = require('../utils/i18n');
const logger = require('../utils/logger')('bot');

function createClient() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers, // privileged — enable in the Developer Portal
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent, // privileged — needed for message logs and prefix commands
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.DirectMessages,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember, Partials.User],
    makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 500 }),
    allowedMentions: { parse: ['users'], repliedUser: false },
  });

  loadCommands();
  loadEvents(client);

  // Dashboard administrative changes → "admin" log channel of the guild.
  bus.on('audit', ({ guildId, actor, action, module, key, newValue }) => {
    const guild = guildId && client.guilds.cache.get(guildId);
    if (!guild) return;
    const value = newValue === undefined ? '' : JSON.stringify(newValue);
    logs.log(guild, 'admin', {
      title: t(guildId, 'logs.dashboardChange'),
      actorId: actor?.id,
      summary: `${actor?.tag || '?'} • ${action}${module ? ` • ${module}` : ''}${key ? `.${key}` : ''}`,
      fields: value ? [{ name: t(guildId, 'logs.field.after'), value: `\`\`\`json\n${value.slice(0, 990)}\n\`\`\`` }] : [],
      data: { action, module, key },
    }).catch(() => null);
  });

  client.on('error', (err) => logger.error('Erro do cliente Discord', err));
  client.on('warn', (msg) => logger.warn(msg));
  client.on('shardDisconnect', () => bus.emit('bot:status'));
  client.on('shardResume', () => bus.emit('bot:status'));
  return client;
}

module.exports = { createClient };
