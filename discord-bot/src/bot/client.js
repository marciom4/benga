'use strict';

const { Client, GatewayIntentBits, Partials, Options } = require('discord.js');
const { loadEvents } = require('../handlers/eventHandler');
const { loadCommands } = require('../handlers/commandHandler');
const bus = require('../services/eventBus');
const registry = require('./registry');
const logs = require('../systems/logs');
const { t } = require('../utils/i18n');
const logger = require('../utils/logger')('bot');
require('../utils/embedStyle').install();

function createClient({ id = 'main' } = {}) {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers, // privileged — enable in the Developer Portal
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent, // privileged — needed for message logs and prefix commands
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.GuildWebhooks,
      GatewayIntentBits.GuildInvites,
      GatewayIntentBits.GuildVoiceStates,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember, Partials.User],
    // Small caches keep memory low (hosts like Discloud's free plan have ~100 MB).
    // Message logs (deleted/edited) only need recent messages; older ones are logged as uncached.
    makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 100, ReactionManager: 0, PresenceManager: 0 }),
    sweepers: {
      ...Options.DefaultSweeperSettings,
      messages: { interval: 900, lifetime: 3600 },
      threads: { interval: 3600, lifetime: 3600 },
    },
    allowedMentions: { parse: ['users'], repliedUser: false },
  });

  registry.register(id, client);
  loadCommands();
  loadEvents(client);

  // Dashboard administrative changes → "admin" log channel of the guild.
  const onAudit = ({ guildId, actor, action, module, key, newValue }) => {
    const guild = guildId && client.guilds.cache.get(guildId);
    if (!guild || !registry.isHandler(client, guildId)) return;
    const value = newValue === undefined ? '' : JSON.stringify(newValue);
    logs.log(guild, 'admin', {
      title: t(guildId, 'logs.dashboardChange'),
      actorId: actor?.id,
      summary: `${actor?.tag || '?'} • ${action}${module ? ` • ${module}` : ''}${key ? `.${key}` : ''}`,
      fields: value ? [{ name: t(guildId, 'logs.field.after'), value: `\`\`\`json\n${value.slice(0, 990)}\n\`\`\`` }] : [],
      data: { action, module, key },
    }).catch(() => null);
  };
  bus.on('audit', onAudit);
  client.cleanup = () => bus.off('audit', onAudit);

  client.on('error', (err) => logger.error('Erro do cliente Discord', err));
  client.on('warn', (msg) => logger.warn(msg));
  client.on('shardDisconnect', () => bus.emit('bot:status'));
  client.on('shardResume', () => bus.emit('bot:status'));
  return client;
}

module.exports = { createClient };
