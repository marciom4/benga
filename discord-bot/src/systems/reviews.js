'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, EmbedBuilder, MessageFlags,
} = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const { reviews: repo } = require('../database/repositories/engage');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');

/**
 * Avaliações: o membro clica em "Avaliar", escolhe de 1 a 5 estrelas e deixa um comentário.
 * A avaliação vai para o canal público de avaliações e entra na média mostrada no painel.
 */

const stars = (n) => '⭐'.repeat(n) + '☆'.repeat(5 - n);
const DAY = 86_400_000;

function summaryText(guildId) {
  const s = repo.summary(guildId);
  return s.total ? `Média **${s.avg.toFixed(1)}** de 5 · ${s.total} avaliação(ões)` : 'Seja o primeiro a avaliar!';
}

function panelPayload(guild, cfg = settings.get(guild.id, 'reviews')) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('rv:new').setLabel(cfg.buttonLabel || 'Avaliar').setEmoji('⭐').setStyle(ButtonStyle.Success),
  );
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [row] });
  if (cfg.showAverage) {
    payload.embeds = [...(payload.embeds || []), new EmbedBuilder().setColor(0xf5c542).setDescription(`⭐ ${summaryText(guild.id)}`)].slice(0, 10);
  }
  return payload;
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'reviews');
  if (!cfg.panelChannel) throw new Error('Escolha o canal onde fica o botão de avaliar.');
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal inválido ou inacessível.');
  const payload = panelPayload(guild, cfg);
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'reviews', { panelMessageId: msg.id });
  return msg;
}

async function refreshPanel(guild) {
  const cfg = settings.get(guild.id, 'reviews');
  if (!cfg.panelChannel || !cfg.panelMessageId || !cfg.showAverage) return;
  const channel = guild.channels.cache.get(cfg.panelChannel);
  const msg = channel?.isTextBased() ? await channel.messages.fetch(cfg.panelMessageId).catch(() => null) : null;
  if (msg) await msg.edit(panelPayload(guild, cfg)).catch(() => null);
}

async function openModal(interaction) {
  const reply = (embed) => interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  if (!settings.isEnabled(interaction.guildId, 'reviews')) return reply(quick.error('As avaliações estão desligadas no momento.'));
  const cfg = settings.get(interaction.guildId, 'reviews');
  const last = repo.lastOf(interaction.guildId, interaction.user.id);
  if (last && cfg.cooldownDays && Date.now() - last.created_at < cfg.cooldownDays * DAY) {
    return reply(quick.info(`Você já avaliou. Poderá avaliar de novo <t:${Math.floor((last.created_at + cfg.cooldownDays * DAY) / 1000)}:R>.`));
  }
  const labels = [
    new LabelBuilder().setLabel('Sua nota').setStringSelectMenuComponent(new StringSelectMenuBuilder().setCustomId('rv_stars').setRequired(true).setMinValues(1).setMaxValues(1)
      .setPlaceholder('Escolha de 1 a 5 estrelas').addOptions([5, 4, 3, 2, 1].map((n) => ({ label: `${n} estrela${n > 1 ? 's' : ''}`, value: String(n), emoji: '⭐', description: ['Muito ruim', 'Ruim', 'Regular', 'Bom', 'Excelente'][n - 1] })))),
    new LabelBuilder().setLabel(cfg.requireComment ? 'Comentário' : 'Comentário (opcional)').setTextInputComponent(new TextInputBuilder().setCustomId('rv_comment').setStyle(TextInputStyle.Paragraph)
      .setRequired(!!cfg.requireComment).setMaxLength(800).setPlaceholder('Conte como foi a sua experiência.')),
  ];
  if (cfg.askAbout) {
    labels.push(new LabelBuilder().setLabel(cfg.aboutLabel || 'Quem te atendeu? (opcional)').setTextInputComponent(new TextInputBuilder().setCustomId('rv_about').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(100)));
  }
  return interaction.showModal(new ModalBuilder().setCustomId('rv:form').setTitle('Avaliar').addLabelComponents(labels));
}

async function handleSubmit(interaction) {
  const cfg = settings.get(interaction.guildId, 'reviews');
  let value = NaN;
  try { value = Number(interaction.fields.getStringSelectValues('rv_stars')?.[0]); } catch { /* nada */ }
  if (!Number.isInteger(value) || value < 1 || value > 5) return interaction.reply({ embeds: [quick.error('Escolha de 1 a 5 estrelas.')], flags: MessageFlags.Ephemeral });
  let raw = '';
  try { raw = interaction.fields.getTextInputValue('rv_comment') || ''; } catch { /* vazio */ }
  const comment = raw.trim().replace(/@(everyone|here)/g, '@\u200b$1') || null;
  let about = null;
  try { about = (interaction.fields.getTextInputValue('rv_about') || '').trim() || null; } catch { /* campo desligado */ }
  const r = repo.create({ guild_id: interaction.guildId, user_id: interaction.user.id, user_tag: interaction.user.tag || interaction.user.username, stars: value, comment, about });
  const channel = cfg.reviewsChannel ? interaction.guild.channels.cache.get(cfg.reviewsChannel) : null;
  if (channel?.isTextBased()) {
    const embed = new EmbedBuilder().setColor(value >= 4 ? 0x22c55e : value === 3 ? 0xf59e0b : 0xef4444)
      .setAuthor({ name: interaction.user.globalName || interaction.user.username, iconURL: interaction.user.displayAvatarURL() })
      .setTitle(stars(value)).setDescription(comment || '*Sem comentário.*').setFooter({ text: `Avaliação #${r.id}` }).setTimestamp(new Date());
    if (about) embed.addFields({ name: cfg.aboutLabel?.replace(/\s*\(opcional\)/i, '') || 'Atendido por', value: about.slice(0, 1024) });
    const msg = await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
    if (msg) repo.setMessage(r.id, channel.id, msg.id);
  }
  if (cfg.rewardRole && value) {
    await interaction.member.roles.add(cfg.rewardRole, 'Deixou uma avaliação').catch(() => null);
  }
  refreshPanel(interaction.guild).catch(() => null);
  bus.realtime(interaction.guildId, 'review:new', { id: r.id });
  return interaction.reply({ embeds: [quick.success(`Obrigado pela avaliação! ${stars(value)}`)], flags: MessageFlags.Ephemeral });
}

async function remove(guild, id) {
  const r = repo.find(guild.id, Number(id));
  if (!r) throw new Error('Avaliação não encontrada.');
  if (r.channel_id && r.message_id) {
    const channel = guild.channels.cache.get(r.channel_id);
    const msg = channel?.isTextBased() ? await channel.messages.fetch(r.message_id).catch(() => null) : null;
    await msg?.delete().catch(() => null);
  }
  repo.remove(guild.id, r.id);
  refreshPanel(guild).catch(() => null);
}

module.exports = { publishPanel, openModal, handleSubmit, remove, stars };
