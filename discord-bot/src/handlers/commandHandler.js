'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  Collection, SlashCommandBuilder, REST, Routes, MessageFlags, ChannelType,
} = require('discord.js');
const config = require('../config');
const settings = require('../services/settingsService');
const stats = require('../services/statsService');
const CommandContext = require('./commandContext');
const { quick } = require('../utils/messageBuilder');
const { t } = require('../utils/i18n');
const { hasModPermission } = require('../utils/permissions');
const { ModerationError } = require('../systems/moderation');
const logger = require('../utils/logger')('commands');

const commands = new Collection();
const aliases = new Collection();
const cooldowns = new Map();

function loadCommands() {
  if (commands.size) return commands;
  const base = path.join(__dirname, '..', 'commands');
  for (const folder of fs.readdirSync(base)) {
    const dir = path.join(base, folder);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
      const command = require(path.join(dir, file));
      if (!command.name || typeof command.execute !== 'function') {
        logger.warn(`Comando inválido ignorado: ${folder}/${file}`);
        continue;
      }
      command.category = command.category || folder;
      commands.set(command.name, command);
      for (const alias of command.aliases || []) aliases.set(alias, command.name);
    }
  }
  logger.info(`${commands.size} comandos carregados.`);
  return commands;
}

// ───────────────────────────── Slash builder ─────────────────────────────

function addOptions(builder, options = []) {
  for (const o of options) {
    const setup = (opt) => {
      opt.setName(o.name).setDescription(o.description).setRequired(!!o.required);
      if (o.descriptionEn) opt.setDescriptionLocalizations({ 'en-US': o.descriptionEn, 'en-GB': o.descriptionEn });
      if (o.choices) opt.addChoices(...o.choices);
      if (o.min !== undefined && opt.setMinValue) opt.setMinValue(o.min);
      if (o.max !== undefined && opt.setMaxValue) opt.setMaxValue(o.max);
      if (o.maxLength && opt.setMaxLength) opt.setMaxLength(o.maxLength);
      if (o.channelTypes && opt.addChannelTypes) opt.addChannelTypes(...o.channelTypes);
      return opt;
    };
    switch (o.type) {
      case 'user': builder.addUserOption(setup); break;
      case 'integer': builder.addIntegerOption(setup); break;
      case 'number': builder.addNumberOption(setup); break;
      case 'boolean': builder.addBooleanOption(setup); break;
      case 'channel': builder.addChannelOption(setup); break;
      case 'role': builder.addRoleOption(setup); break;
      default: builder.addStringOption(setup);
    }
  }
}

function toSlashJSON(command) {
  const builder = new SlashCommandBuilder().setName(command.name).setDescription(command.description).setDMPermission(false);
  if (command.descriptionEn) builder.setDescriptionLocalizations({ 'en-US': command.descriptionEn, 'en-GB': command.descriptionEn });
  if (command.subcommands) {
    for (const sub of command.subcommands) {
      builder.addSubcommand((s) => {
        s.setName(sub.name).setDescription(sub.description);
        if (sub.descriptionEn) s.setDescriptionLocalizations({ 'en-US': sub.descriptionEn, 'en-GB': sub.descriptionEn });
        addOptions(s, sub.options);
        return s;
      });
    }
  } else {
    addOptions(builder, command.options);
  }
  return builder.toJSON();
}

/**
 * Registra os comandos slash. Sem `client` usa o bot principal do .env; com um cliente
 * (bot extra) usa o token e o aplicativo dele, sempre de forma global.
 */
async function deployCommands(client = null) {
  if (!commands.size) loadCommands();
  const body = commands.map(toSlashJSON);
  const isMain = !client || !client.botId || client.botId === 'main';
  const token = isMain ? config.discord.token : client.token;
  const appId = isMain ? config.discord.clientId : (client.application?.id || client.user.id);
  const devGuild = isMain ? config.discord.devGuildId : '';
  const rest = new REST({ version: '10' }).setToken(token);
  const route = devGuild ? Routes.applicationGuildCommands(appId, devGuild) : Routes.applicationCommands(appId);
  await rest.put(route, { body });
  logger.info(`${body.length} comandos slash registrados ${devGuild ? `no servidor ${devGuild}` : 'globalmente'}${isMain ? '' : ` para ${client.user.tag}`}.`);
  return body.length;
}

// ───────────────────────────── Checks ─────────────────────────────

function checkAccess(command, member, guild) {
  if (command.module && !settings.isEnabled(guild.id, command.module)) return t(guild.id, 'cmd.moduleDisabled');
  if (command.userPermission !== undefined && !hasModPermission(member, command.userPermission)) return t(guild.id, 'cmd.noPermission');
  if (command.botPermissions?.length) {
    const missing = guild.members.me.permissions.missing(command.botPermissions);
    if (missing.length) return t(guild.id, 'cmd.botMissing', { perms: missing.join(', ') });
  }
  return null;
}

function checkCooldown(command, userId) {
  const seconds = command.cooldown ?? 2;
  const key = `${command.name}:${userId}`;
  const until = cooldowns.get(key) || 0;
  if (Date.now() < until) return Math.ceil((until - Date.now()) / 1000);
  cooldowns.set(key, Date.now() + seconds * 1000);
  return 0;
}

async function run(command, ctx) {
  try {
    await command.execute(ctx);
    stats.increment(ctx.guild.id, 'commands');
  } catch (err) {
    const message = err instanceof ModerationError ? t(ctx.guild.id, err.key, err.vars) : t(ctx.guild.id, 'cmd.error', { error: err.message });
    if (!(err instanceof ModerationError)) logger.error(`Erro no comando ${command.name}`, err);
    await ctx.reply({ embeds: [quick.error(message)] }, { ephemeral: true }).catch(() => null);
  }
}

// ───────────────────────────── Slash execution ─────────────────────────────

async function handleSlash(interaction) {
  const command = commands.get(interaction.commandName);
  if (!command) return;
  if (!interaction.inGuild()) return interaction.reply({ content: 'Use os comandos dentro de um servidor.', flags: MessageFlags.Ephemeral });
  const problem = checkAccess(command, interaction.member, interaction.guild);
  if (problem) return interaction.reply({ embeds: [quick.error(problem)], flags: MessageFlags.Ephemeral });
  const wait = checkCooldown(command, interaction.user.id);
  if (wait) return interaction.reply({ embeds: [quick.warning(t(interaction.guildId, 'cmd.cooldown', { seconds: wait }))], flags: MessageFlags.Ephemeral });
  return run(command, new CommandContext({ interaction, command }));
}

// ───────────────────────────── Prefix execution ─────────────────────────────

const ID_RE = /^(?:<[@#][!&]?)?(\d{15,25})>?$/;

async function parseArgs(message, optionDefs, tokens) {
  const values = new Map();
  const { guild } = message;
  for (let i = 0; i < optionDefs.length; i++) {
    const o = optionDefs[i];
    const isLastString = (o.type === 'string' || !o.type) && optionDefs.slice(i + 1).every((x) => !x.required);
    let raw = tokens.shift();
    if (raw === undefined) {
      if (o.required) throw new Error(`missing:${o.name}`);
      continue;
    }
    if (isLastString && o.rest !== false) {
      raw = [raw, ...tokens.splice(0)].join(' ');
    }
    switch (o.type) {
      case 'user': {
        const id = raw.match(ID_RE)?.[1];
        const user = id ? await message.client.users.fetch(id).catch(() => null) : null;
        if (!user) throw new Error(`invalid:${o.name}`);
        values.set(o.name, user);
        values.set(`${o.name}:member`, await guild.members.fetch(id).catch(() => null));
        break;
      }
      case 'channel': {
        const id = raw.match(ID_RE)?.[1];
        const ch = id ? guild.channels.cache.get(id) : null;
        if (!ch || (o.channelTypes && !o.channelTypes.includes(ch.type))) throw new Error(`invalid:${o.name}`);
        values.set(o.name, ch);
        break;
      }
      case 'role': {
        const id = raw.match(ID_RE)?.[1];
        const role = id ? guild.roles.cache.get(id) : null;
        if (!role) throw new Error(`invalid:${o.name}`);
        values.set(o.name, role);
        break;
      }
      case 'integer':
      case 'number': {
        const n = o.type === 'integer' ? parseInt(raw, 10) : Number(raw);
        if (Number.isNaN(n) || (o.min !== undefined && n < o.min) || (o.max !== undefined && n > o.max)) throw new Error(`invalid:${o.name}`);
        values.set(o.name, n);
        break;
      }
      case 'boolean':
        values.set(o.name, ['true', 'sim', 'yes', '1', 'on'].includes(raw.toLowerCase()));
        break;
      default: {
        if (o.choices && !o.choices.some((c) => c.value === raw)) throw new Error(`invalid:${o.name}`);
        values.set(o.name, o.maxLength ? raw.slice(0, o.maxLength) : raw);
      }
    }
  }
  return values;
}

function usage(prefix, command, sub) {
  const opts = (sub ? sub.options : command.options) || [];
  return `${prefix}${command.name}${sub ? ` ${sub.name}` : ''} ${opts.map((o) => (o.required ? `<${o.name}>` : `[${o.name}]`)).join(' ')}`.trim();
}

async function handlePrefix(message) {
  if (!message.guild || message.author.bot || !message.content) return false;
  if (!settings.isEnabled(message.guild.id, 'prefixCommands')) return false;
  const { prefix } = settings.get(message.guild.id, 'general');
  if (!message.content.startsWith(prefix)) return false;
  const tokens = message.content.slice(prefix.length).trim().split(/\s+/).filter(Boolean);
  const name = tokens.shift()?.toLowerCase();
  if (!name) return false;
  const command = commands.get(name) || commands.get(aliases.get(name));
  if (!command || command.slashOnly) return false;

  const problem = checkAccess(command, message.member, message.guild);
  if (problem) {
    await message.reply({ embeds: [quick.error(problem)], allowedMentions: { parse: [] } }).catch(() => null);
    return true;
  }
  const wait = checkCooldown(command, message.author.id);
  if (wait) return true;

  let sub = null;
  let defs = command.options || [];
  if (command.subcommands) {
    const subName = tokens.shift()?.toLowerCase();
    sub = command.subcommands.find((s) => s.name === subName);
    if (!sub) {
      await message.reply({
        embeds: [quick.info(command.subcommands.map((s) => `\`${usage(prefix, command, s)}\` — ${s.description}`).join('\n'), t(message.guild.id, 'cmd.usage'))],
        allowedMentions: { parse: [] },
      }).catch(() => null);
      return true;
    }
    defs = sub.options || [];
  }

  let values;
  try {
    values = await parseArgs(message, defs, tokens);
  } catch (err) {
    const [kind, opt] = err.message.split(':');
    await message.reply({
      embeds: [quick.error(`${t(message.guild.id, kind === 'missing' ? 'cmd.missingArg' : 'cmd.invalidArg', { arg: opt })}\n\`${usage(prefix, command, sub)}\``)],
      allowedMentions: { parse: [] },
    }).catch(() => null);
    return true;
  }
  await run(command, new CommandContext({ message, command, values, subcommand: sub?.name || null }));
  return true;
}

module.exports = { loadCommands, deployCommands, handleSlash, handlePrefix, commands, toSlashJSON, ChannelType };
