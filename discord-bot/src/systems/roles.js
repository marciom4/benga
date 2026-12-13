'use strict';

const { mention, mentionWithTag, isUserId } = require('../utils/mention');

const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const { panels, temp } = require('../database/repositories/roles');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { t } = require('../utils/i18n');
const { unmanageableRoles } = require('../utils/permissions');
const { formatDuration, discordTs, parseDuration } = require('../utils/time');
const logger = require('../utils/logger')('roles');

// ───────────────────────────── Auto roles ─────────────────────────────

async function onMemberJoin(member) {
  if (!settings.isEnabled(member.guild.id, 'autoroles')) return;
  const cfg = settings.get(member.guild.id, 'autoroles');
  const roles = (member.user.bot ? cfg.botRoles : cfg.humanRoles).filter((r) => member.guild.roles.cache.has(r));
  if (!roles.length) return;
  await member.roles.add(roles, 'Cargo automático de entrada').catch((err) => logger.warn(`Falha no cargo automático (${member.guild.name}): ${err.message}`));
}

// ───────────────────────────── Role panels ─────────────────────────────

/** Normalizes an emoji for reaction comparison: custom emojis → id, unicode → itself. */
function emojiKey(emoji) {
  if (!emoji) return null;
  if (typeof emoji === 'string') {
    const m = emoji.match(/<a?:\w+:(\d+)>/);
    return m ? m[1] : emoji;
  }
  return emoji.id || emoji.name;
}

function buildPanelMessage(guild, panel) {
  const components = [];
  if (panel.type === 'buttons') {
    let row = new ActionRowBuilder();
    for (const r of panel.roles.slice(0, 25)) {
      if (row.components.length === 5) { components.push(row); row = new ActionRowBuilder(); }
      const role = guild.roles.cache.get(r.role_id);
      const btn = new ButtonBuilder().setCustomId(`rp:${panel.id}:${r.role_id}`)
        .setLabel((r.label || role?.name || 'Cargo').slice(0, 80)).setStyle(ButtonStyle[r.style] || ButtonStyle.Secondary);
      if (r.emoji) {
        try { btn.setEmoji(r.emoji); } catch { /* ignore */ }
      }
      row.addComponents(btn);
    }
    if (row.components.length) components.push(row);
  } else if (panel.type === 'select') {
    const menu = new StringSelectMenuBuilder().setCustomId(`rp:sel:${panel.id}`)
      .setPlaceholder(t(guild.id, 'roles.selectPlaceholder'))
      .setMinValues(0)
      .setMaxValues(panel.mode === 'unique' ? 1 : Math.min(25, panel.roles.length));
    for (const r of panel.roles.slice(0, 25)) {
      const role = guild.roles.cache.get(r.role_id);
      const opt = { label: (r.label || role?.name || 'Cargo').slice(0, 100), value: r.role_id };
      if (r.description) opt.description = r.description.slice(0, 100);
      if (r.emoji) opt.emoji = r.emoji;
      menu.addOptions(opt);
    }
    components.push(new ActionRowBuilder().addComponents(menu));
  }
  return buildMessage(panel.message, buildContext({ guild }), { components });
}

async function publishPanel(guild, panelId) {
  const panel = panels.find(guild.id, panelId);
  if (!panel) throw new Error('Painel não encontrado.');
  if (!panel.channel_id) throw new Error('Defina o canal do painel.');
  const bad = unmanageableRoles(guild, panel.roles.map((r) => r.role_id));
  if (bad.length) throw new Error(`O bot não consegue gerenciar estes cargos (posição acima do cargo do bot ou cargo gerenciado): ${bad.map((id) => guild.roles.cache.get(id)?.name || id).join(', ')}`);
  const channel = guild.channels.cache.get(panel.channel_id);
  if (!channel?.isTextBased()) throw new Error('Canal inválido ou inacessível.');
  const payload = buildPanelMessage(guild, panel);

  let msg = null;
  if (panel.message_id) {
    const existing = await channel.messages.fetch(panel.message_id).catch(() => null);
    if (existing) msg = await existing.edit(payload);
  }
  if (!msg) {
    msg = await channel.send(payload);
    panels.setMessage(panel.id, channel.id, msg.id);
  }
  if (panel.type === 'reactions') {
    for (const r of panel.roles) {
      if (r.emoji) await msg.react(r.emoji).catch((err) => logger.warn(`Reação inválida ${r.emoji}: ${err.message}`));
    }
  }
  return msg;
}

async function deletePanelMessage(guild, panel) {
  if (!panel?.channel_id || !panel.message_id) return;
  const channel = guild.channels.cache.get(panel.channel_id);
  const msg = await channel?.messages?.fetch(panel.message_id).catch(() => null);
  await msg?.delete().catch(() => null);
}

/**
 * Applies a role choice according to the panel mode.
 * Returns { added: [], removed: [] }
 */
async function applyChoice(member, panel, selectedIds, { fromSelect = false } = {}) {
  const panelRoleIds = panel.roles.map((r) => r.role_id).filter((id) => member.guild.roles.cache.has(id));
  const has = (id) => member.roles.cache.has(id);
  let add = [];
  let remove = [];

  if (fromSelect) {
    // Select menu: the selection represents the desired state for this panel.
    const wanted = new Set(selectedIds.filter((id) => panelRoleIds.includes(id)));
    if (panel.mode === 'add') add = [...wanted].filter((id) => !has(id));
    else if (panel.mode === 'remove') remove = [...wanted].filter(has);
    else {
      add = [...wanted].filter((id) => !has(id));
      remove = panelRoleIds.filter((id) => has(id) && !wanted.has(id));
    }
  } else {
    const id = selectedIds[0];
    if (!panelRoleIds.includes(id)) return { added: [], removed: [] };
    switch (panel.mode) {
      case 'add': if (!has(id)) add = [id]; break;
      case 'remove': if (has(id)) remove = [id]; break;
      case 'unique':
        if (has(id)) remove = [id];
        else { add = [id]; remove = panelRoleIds.filter((r) => r !== id && has(r)); }
        break;
      default: if (has(id)) remove = [id]; else add = [id];
    }
  }
  if (add.length) await member.roles.add(add, `Painel de cargos: ${panel.name}`);
  if (remove.length) await member.roles.remove(remove, `Painel de cargos: ${panel.name}`);
  return { added: add, removed: remove };
}

function describeChange(guildId, { added, removed }) {
  const parts = [];
  if (added.length) parts.push(t(guildId, 'roles.added', { roles: added.map((r) => `<@&${r}>`).join(', ') }));
  if (removed.length) parts.push(t(guildId, 'roles.removed', { roles: removed.map((r) => `<@&${r}>`).join(', ') }));
  return parts.join('\n') || t(guildId, 'roles.noChange');
}

async function handleButton(interaction, panelId, roleId) {
  const panel = panels.findById(Number(panelId));
  if (!panel || panel.guild_id !== interaction.guildId || !settings.isEnabled(interaction.guildId, 'rolePanels')) {
    return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'roles.error.unavailable'))], flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const result = await applyChoice(interaction.member, panel, [roleId]);
    return interaction.editReply({ embeds: [quick.success(describeChange(interaction.guildId, result))] });
  } catch (err) {
    return interaction.editReply({ embeds: [quick.error(t(interaction.guildId, 'roles.error.apply', { error: err.message }))] });
  }
}

async function handleSelect(interaction, panelId) {
  const panel = panels.findById(Number(panelId));
  if (!panel || panel.guild_id !== interaction.guildId || !settings.isEnabled(interaction.guildId, 'rolePanels')) {
    return interaction.reply({ embeds: [quick.error(t(interaction.guildId, 'roles.error.unavailable'))], flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const result = await applyChoice(interaction.member, panel, interaction.values, { fromSelect: true });
    return interaction.editReply({ embeds: [quick.success(describeChange(interaction.guildId, result))] });
  } catch (err) {
    return interaction.editReply({ embeds: [quick.error(t(interaction.guildId, 'roles.error.apply', { error: err.message }))] });
  }
}

/** Reaction roles: called from messageReactionAdd / Remove. */
async function handleReaction(reaction, user, added) {
  if (user.bot || !reaction.message.guild) return;
  const panel = panels.findByMessage(reaction.message.id);
  if (!panel || panel.type !== 'reactions' || !settings.isEnabled(panel.guild_id, 'rolePanels')) return;
  const key = emojiKey(reaction.emoji);
  const entry = panel.roles.find((r) => emojiKey(r.emoji) === key);
  if (!entry) return;
  const member = await reaction.message.guild.members.fetch(user.id).catch(() => null);
  if (!member) return;
  try {
    if (added) {
      if (panel.mode === 'remove') await member.roles.remove(entry.role_id, `Reação: ${panel.name}`);
      else {
        await member.roles.add(entry.role_id, `Reação: ${panel.name}`);
        if (panel.mode === 'unique') {
          const others = panel.roles.map((r) => r.role_id).filter((r) => r !== entry.role_id && member.roles.cache.has(r));
          if (others.length) await member.roles.remove(others, `Reação: ${panel.name}`);
        }
      }
    } else if (panel.mode === 'toggle' || panel.mode === 'unique') {
      await member.roles.remove(entry.role_id, `Reação removida: ${panel.name}`);
    }
  } catch (err) {
    logger.warn(`Falha no cargo por reação: ${err.message}`);
  }
}

// ───────────────────────────── Temporary roles ─────────────────────────────

/**
 * Gives a role for a limited time.
 * @param {object} actor { id, tag }
 */
async function giveTemporary(guild, { userId, roleId, duration, actor }) {
  if (!settings.isEnabled(guild.id, 'tempRoles')) throw new Error(t(guild.id, 'roles.error.tempDisabled'));
  const ms = typeof duration === 'number' ? duration : parseDuration(duration);
  if (!ms || ms < 60_000 || ms > 365 * 86_400_000) throw new Error(t(guild.id, 'roles.error.duration'));
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) throw new Error(t(guild.id, 'mod.error.notMember'));
  if (unmanageableRoles(guild, [roleId]).length) throw new Error(t(guild.id, 'roles.error.unmanageable'));
  await member.roles.add(roleId, `Cargo temporário (${formatDuration(ms)}) por ${actor.tag}`);
  const record = temp.create({ guild_id: guild.id, user_id: userId, user_tag: member.user.username, role_id: roleId, expires_at: Date.now() + ms, assigned_by: actor.id });
  bus.realtime(guild.id, 'temprole:changed', { id: record.id });
  await logs.log(guild, 'memberRoles', {
    title: t(guild.id, 'roles.log.tempAdded'),
    actorId: actor.id,
    targetId: userId,
    summary: `<@${userId}> ← <@&${roleId}> (${formatDuration(ms)})`,
    fields: [
      { name: t(guild.id, 'mod.field.moderator'), value: mention(actor), inline: true },
      { name: t(guild.id, 'roles.expires'), value: discordTs(record.expires_at, 'R'), inline: true },
    ],
    data: { tempRoleId: record.id },
  });
  return record;
}

async function removeTemporary(guild, recordId, actor) {
  const record = temp.find(guild.id, recordId);
  if (!record || !record.active) throw new Error(t(guild.id, 'roles.error.tempNotFound'));
  temp.deactivate(record.id);
  const member = await guild.members.fetch(record.user_id).catch(() => null);
  await member?.roles.remove(record.role_id, `Cargo temporário removido por ${actor.tag}`).catch(() => null);
  bus.realtime(guild.id, 'temprole:changed', { id: record.id });
  return record;
}

/** Called by the scheduler: removes expired temporary roles. */
async function processExpired(client) {
  for (const record of temp.due()) {
    temp.deactivate(record.id);
    const guild = require('../bot/registry').findGuild(record.guild_id);
    if (!guild) continue;
    const member = await guild.members.fetch(record.user_id).catch(() => null);
    if (member?.roles.cache.has(record.role_id)) {
      await member.roles.remove(record.role_id, 'Cargo temporário expirado').catch((err) => logger.warn(`Falha ao remover cargo temporário: ${err.message}`));
    }
    bus.realtime(guild.id, 'temprole:changed', { id: record.id });
    await logs.log(guild, 'memberRoles', {
      title: t(guild.id, 'roles.log.tempExpired'),
      targetId: record.user_id,
      summary: `<@${record.user_id}> → <@&${record.role_id}>`,
      data: { tempRoleId: record.id },
    });
  }
}

module.exports = {
  onMemberJoin, buildPanelMessage, publishPanel, deletePanelMessage, handleButton, handleSelect, handleReaction,
  giveTemporary, removeTemporary, processExpired,
};
