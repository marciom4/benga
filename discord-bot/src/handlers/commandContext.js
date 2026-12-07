'use strict';

const { MessageFlags } = require('discord.js');
const { translator } = require('../utils/i18n');

/**
 * Unified context for slash and prefix commands so each command is written once.
 */
class CommandContext {
  constructor({ interaction = null, message = null, command, values = new Map(), subcommand = null }) {
    this.interaction = interaction;
    this.message = message;
    this.command = command;
    this.isSlash = !!interaction;
    this.guild = interaction?.guild || message?.guild;
    this.member = interaction?.member || message?.member;
    this.user = interaction?.user || message?.author;
    this.channel = interaction?.channel || message?.channel;
    this.client = interaction?.client || message?.client;
    this.t = translator(this.guild?.id);
    this._values = values;
    this._sub = subcommand;
    this._replied = null;
  }

  get subcommand() {
    if (this.isSlash) return this.interaction.options.getSubcommand(false);
    return this._sub;
  }

  _get(name, slashGetter) {
    if (this.isSlash) return slashGetter(name) ?? null;
    return this._values.get(name) ?? null;
  }

  getUser(name) { return this._get(name, (n) => this.interaction.options.getUser(n)); }
  getMember(name) { return this.isSlash ? this.interaction.options.getMember(name) ?? null : this._values.get(`${name}:member`) ?? null; }
  getString(name) { return this._get(name, (n) => this.interaction.options.getString(n)); }
  getInteger(name) { return this._get(name, (n) => this.interaction.options.getInteger(n)); }
  getNumber(name) { return this._get(name, (n) => this.interaction.options.getNumber(n)); }
  getBoolean(name) { return this._get(name, (n) => this.interaction.options.getBoolean(n)); }
  getChannel(name) { return this._get(name, (n) => this.interaction.options.getChannel(n)); }
  getRole(name) { return this._get(name, (n) => this.interaction.options.getRole(n)); }

  async defer(ephemeral = false) {
    if (this.isSlash && !this.interaction.deferred && !this.interaction.replied) {
      await this.interaction.deferReply(ephemeral ? { flags: MessageFlags.Ephemeral } : {});
    } else if (!this.isSlash) {
      await this.channel.sendTyping().catch(() => null);
    }
  }

  /**
   * Replies to the command. `ephemeral` only applies to slash commands.
   * payload may be a string or message options.
   */
  async reply(payload, { ephemeral = false } = {}) {
    const options = typeof payload === 'string' ? { content: payload } : { ...payload };
    options.allowedMentions = options.allowedMentions || { parse: [] };
    if (this.isSlash) {
      if (this.interaction.deferred || this.interaction.replied) return this.interaction.editReply(options);
      if (ephemeral) options.flags = MessageFlags.Ephemeral;
      return this.interaction.reply(options);
    }
    return this.message.reply({ ...options, failIfNotExists: false });
  }

  async followUp(payload, { ephemeral = false } = {}) {
    const options = typeof payload === 'string' ? { content: payload } : { ...payload };
    options.allowedMentions = options.allowedMentions || { parse: [] };
    if (this.isSlash) return this.interaction.followUp(ephemeral ? { ...options, flags: MessageFlags.Ephemeral } : options);
    return this.channel.send(options);
  }
}

module.exports = CommandContext;
