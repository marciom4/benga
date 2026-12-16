'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder,
  EmbedBuilder, MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const settings = require('../services/settingsService');
const bus = require('../services/eventBus');
const logs = require('./logs');
const repo = require('../database/repositories/actions');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const { hasAnyRole } = require('../utils/permissions');
const logger = require('../utils/logger')('actions');

/**
 * Contador de ações: alguém registra uma ação (pequena, média ou grande), o bot cria um painel
 * com os botões Entrar/Sair, Vitória e Derrota. O resultado conta para todos que estavam na ação.
 */

const SIZES = ['small', 'medium', 'large'];
const SIZE_EMOJI = { small: '🟢', medium: '🟡', large: '🔴' };
const STATUS = {
  open: { label: '⚔️ Em andamento', color: 0x3b82f6 },
  won: { label: '🏆 Vitória', color: 0x22c55e },
  lost: { label: '💀 Derrota', color: 0xef4444 },
  cancelled: { label: '🚫 Cancelada', color: 0x6b7280 },
};
const ephemeral = (embed, components = []) => ({ embeds: [embed], components, flags: MessageFlags.Ephemeral });

// ───────────────────────────── Painel ─────────────────────────────

function problems(guild, cfg = settings.get(guild.id, 'actions')) {
  const out = [];
  const target = cfg.actionsChannel || cfg.panelChannel;
  if (target && !guild.channels.cache.get(target)?.isTextBased()) out.push('O canal das ações não existe mais. Escolha outro.');
  return out;
}

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'actions');
  if (!cfg.panelChannel) throw new Error('Escolha o canal onde a mensagem de registrar ação vai ficar.');
  const list = problems(guild, cfg);
  if (list.length) throw new Error(list.join(' '));
  const channel = guild.channels.cache.get(cfg.panelChannel);
  if (!channel?.isTextBased()) throw new Error('Canal inválido ou inacessível.');
  const btn = new ButtonBuilder().setCustomId('ac:new').setLabel(cfg.buttonLabel).setStyle(ButtonStyle.Primary);
  if (cfg.buttonEmoji) { try { btn.setEmoji(cfg.buttonEmoji); } catch { /* emoji inválido */ } }
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [new ActionRowBuilder().addComponents(btn)] });
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'actions', { panelMessageId: msg.id });
  return msg;
}

const canCreate = (member, cfg) => !cfg.creatorRoles.length || hasAnyRole(member, [...cfg.creatorRoles, ...cfg.managerRoles], PermissionFlagsBits.ManageGuild);
const canManage = (member, cfg, action) => action.creator_id === member.id || hasAnyRole(member, cfg.managerRoles, PermissionFlagsBits.ManageGuild);

// ───────────────────────────── Criar ─────────────────────────────

async function handleNew(interaction) {
  const { guild, member } = interaction;
  if (!settings.isEnabled(guild.id, 'actions')) return interaction.reply(ephemeral(quick.error('O registro de ações está desligado.')));
  const cfg = settings.get(guild.id, 'actions');
  if (!canCreate(member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para registrar ações.')));
  const row = new ActionRowBuilder().addComponents(SIZES.map((k) => new ButtonBuilder().setCustomId(`ac:size:${k}`)
    .setLabel(`${cfg.sizes[k].label}${cfg.sizes[k].max ? ` (até ${cfg.sizes[k].max})` : ''}`.slice(0, 80)).setEmoji(SIZE_EMOJI[k])
    .setStyle(k === 'small' ? ButtonStyle.Success : k === 'medium' ? ButtonStyle.Primary : ButtonStyle.Danger)));
  return interaction.reply(ephemeral(new EmbedBuilder().setColor(0x22c55e).setTitle('Registrar ação').setDescription('Qual é o tamanho da ação?'), [row]));
}

async function handleSize(interaction, size) {
  if (!SIZES.includes(size)) return null;
  const cfg = settings.get(interaction.guildId, 'actions');
  if (!canCreate(interaction.member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para registrar ações.')));
  const s = cfg.sizes[size];
  const labels = [];
  if (s.names.length) {
    labels.push(new LabelBuilder().setLabel('Qual ação?').setStringSelectMenuComponent(
      new StringSelectMenuBuilder().setCustomId('action_name').setMinValues(1).setMaxValues(1).setRequired(true).setPlaceholder('Escolha a ação')
        .addOptions(s.names.map((n, i) => ({ label: n.slice(0, 100), value: String(i) }))),
    ));
  } else {
    labels.push(new LabelBuilder().setLabel('Nome da ação').setTextInputComponent(
      new TextInputBuilder().setCustomId('action_text').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80).setPlaceholder('Ex.: Banco Central'),
    ));
  }
  return interaction.showModal(new ModalBuilder().setCustomId(`ac:create:${size}`).setTitle(`Ação ${s.label.toLowerCase()}`.slice(0, 45)).addLabelComponents(labels));
}

function view(guild, a, cfg = settings.get(guild.id, 'actions')) {
  const s = cfg.sizes[a.size] || { label: a.size, max: 0 };
  const st = STATUS[a.status];
  const people = a.participants.map((p, i) => `${i + 1}. <@${p.user_id}>`).join('\n') || '*Ninguém ainda*';
  const embed = new EmbedBuilder().setColor(st.color)
    .setTitle(`${SIZE_EMOJI[a.size] || ''} Ação ${s.label.toLowerCase()}: ${a.name}`.slice(0, 256))
    .setDescription(`Registrada por <@${a.creator_id}>`)
    .addFields(
      { name: 'Situação', value: `${st.label}${a.ended_by && a.status !== 'open' ? ` (por <@${a.ended_by}>)` : ''}`, inline: true },
      { name: 'Participantes', value: `${a.participants.length}${s.max ? `/${s.max}` : ''}`, inline: true },
      { name: 'Quem está na ação', value: people.slice(0, 1024) },
    )
    .setFooter({ text: `Ação #${a.id}` }).setTimestamp(new Date(a.ended_at || a.created_at));
  if (a.status !== 'open') return { embeds: [embed], components: [] };
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`ac:win:${a.id}`).setLabel('Vitória').setEmoji('🏆').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`ac:lose:${a.id}`).setLabel('Derrota').setEmoji('💀').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`ac:join:${a.id}`).setLabel('Entrar / Sair da ação').setEmoji('🔁').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`ac:cancel:${a.id}`).setLabel('Cancelar').setStyle(ButtonStyle.Secondary),
  );
  return { embeds: [embed], components: [row] };
}

async function handleCreate(interaction, size) {
  const { guild, member } = interaction;
  if (!SIZES.includes(size)) return null;
  const cfg = settings.get(guild.id, 'actions');
  if (!canCreate(member, cfg)) return interaction.reply(ephemeral(quick.error('Você não tem permissão para registrar ações.')));
  const s = cfg.sizes[size];
  let name = '';
  if (s.names.length) {
    let idx = NaN;
    try { idx = Number(interaction.fields.getStringSelectValues('action_name')?.[0]); } catch { /* nada */ }
    name = s.names[idx] || '';
  } else {
    try { name = interaction.fields.getTextInputValue('action_text').trim(); } catch { name = ''; }
  }
  if (!name) return interaction.reply(ephemeral(quick.error('Escolha ou escreva o nome da ação.')));
  const channel = guild.channels.cache.get(cfg.actionsChannel || '') || interaction.channel;
  if (!channel?.isTextBased()) return interaction.reply(ephemeral(quick.error('Canal das ações inválido. Avise a equipe.')));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const created = repo.create({ guild_id: guild.id, name, size, creator_id: member.id, creator_tag: member.user.username });
  repo.toggle(created.id, member.id, member.user.username, s.max);
  const a = repo.find(created.id);
  let msg;
  try {
    msg = await channel.send({ content: cfg.mentionRole ? `<@&${cfg.mentionRole}>` : undefined, ...view(guild, a, cfg), allowedMentions: { roles: cfg.mentionRole ? [cfg.mentionRole] : [] } });
  } catch (err) {
    logger.warn(`Falha ao enviar painel da ação: ${err.message}`);
    repo.finish(a.id, 'cancelled', member.id);
    return interaction.editReply({ embeds: [quick.error('Não consegui mandar a ação no canal. O bot pode estar sem permissão lá.')] });
  }
  repo.setMessage(a.id, msg.channel.id, msg.id);
  bus.realtime(guild.id, 'actions:updated', { id: a.id });
  return interaction.editReply({ embeds: [quick.success(`Ação registrada: ${msg.url}\nVocê já entrou nela. Chame a equipe para clicar em **Entrar / Sair da ação**.`)] });
}

// ───────────────────────────── Botões ─────────────────────────────

function load(interaction, id) {
  const a = repo.find(Number(id));
  if (!a || a.guild_id !== interaction.guildId) return null;
  return a;
}

async function refresh(guild, a) {
  if (!a.channel_id || !a.message_id) return;
  const channel = guild.channels.cache.get(a.channel_id);
  const msg = channel?.isTextBased() ? await channel.messages.fetch(a.message_id).catch(() => null) : null;
  if (msg) await msg.edit(view(guild, a)).catch(() => null);
}

async function handleJoin(interaction, id) {
  const a = load(interaction, id);
  if (!a) return interaction.reply(ephemeral(quick.error('Ação não encontrada.')));
  if (a.status !== 'open') return interaction.reply(ephemeral(quick.warning('Esta ação já terminou.')));
  const cfg = settings.get(interaction.guildId, 'actions');
  const r = repo.toggle(a.id, interaction.user.id, interaction.user.username, cfg.sizes[a.size]?.max || 0);
  if (r === 'full') return interaction.reply(ephemeral(quick.warning(`A ação está cheia (máximo de ${cfg.sizes[a.size].max}).`)));
  await interaction.update(view(interaction.guild, repo.find(a.id), cfg));
  bus.realtime(interaction.guildId, 'actions:updated', { id: a.id });
  return interaction.followUp(ephemeral(r === 'joined' ? quick.success('Você entrou na ação.') : quick.info('Você saiu da ação.')));
}

/** Encerra a ação (vitória, derrota ou cancelada). Usado pelos botões e pelo painel. */
async function finish(guild, id, status, actor) {
  const a = repo.find(Number(id));
  if (!a || a.guild_id !== guild.id) throw new Error('Ação não encontrada.');
  if (!repo.finish(a.id, status, actor.id)) throw new Error('Esta ação já foi encerrada.');
  const done = repo.find(a.id);
  await refresh(guild, done);
  bus.realtime(guild.id, 'actions:updated', { id: a.id, status });
  const cfg = settings.get(guild.id, 'actions');
  if (cfg.logChannel && status !== 'cancelled') {
    const log = guild.channels.cache.get(cfg.logChannel);
    if (log?.isTextBased()) await log.send(view(guild, done, cfg)).catch(() => null);
  }
  await logs.log(guild, 'actions', {
    title: `Ação #${a.id}: ${STATUS[status].label}`, actorId: actor.id,
    summary: `${a.name} (${cfg.sizes[a.size]?.label || a.size}) com ${done.participants.length} participante(s), encerrada por ${actor.tag}.`, data: { actionId: a.id },
  }).catch(() => null);
  return done;
}

async function handleFinish(interaction, id, status) {
  const a = load(interaction, id);
  if (!a) return interaction.reply(ephemeral(quick.error('Ação não encontrada.')));
  if (a.status !== 'open') return interaction.reply(ephemeral(quick.warning('Esta ação já terminou.')));
  const cfg = settings.get(interaction.guildId, 'actions');
  if (!canManage(interaction.member, cfg, a)) return interaction.reply(ephemeral(quick.error('Só quem registrou a ação ou a equipe pode encerrar.')));
  await interaction.deferUpdate();
  try {
    await finish(interaction.guild, a.id, status, { id: interaction.user.id, tag: interaction.user.username });
  } catch (err) {
    return interaction.followUp(ephemeral(quick.error(err.message)));
  }
  return null;
}

module.exports = { SIZES, problems, publishPanel, finish, view, handleNew, handleSize, handleCreate, handleJoin, handleFinish };
