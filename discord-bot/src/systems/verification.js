'use strict';

const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags, AttachmentBuilder, EmbedBuilder,
} = require('discord.js');
const settings = require('../services/settingsService');
const { buildMessage, quick } = require('../utils/messageBuilder');
const { buildContext } = require('../utils/placeholders');
const captcha = require('../utils/captcha');
const { alert } = require('./protection');
const logs = require('./logs');
const logger = require('../utils/logger')('verificacao');

/**
 * Verificação: o membro clica em "Verificar", vê um código numa imagem e digita o código.
 * Acertando, ganha os cargos de verificado (e perde os de não verificado).
 */

const pending = new Map(); // `${guildId}:${userId}` → { code, expires, attempts }
const failures = new Map(); // `${guildId}:${userId}` → { count, until }
const CODE_TTL = 5 * 60_000;
const MAX_ATTEMPTS = 3;
const COOLDOWN = 5 * 60_000;

async function publishPanel(guild) {
  const cfg = settings.get(guild.id, 'verification');
  if (!cfg.channel) throw new Error('Escolha o canal da verificação.');
  if (!cfg.verifiedRoles.length && !cfg.removeRoles.length) throw new Error('Escolha o cargo que o membro ganha ao se verificar.');
  const channel = guild.channels.cache.get(cfg.channel);
  if (!channel?.isTextBased()) throw new Error('Canal da verificação inválido ou inacessível.');
  const btn = new ButtonBuilder().setCustomId('vf:start').setLabel(cfg.buttonLabel).setStyle(ButtonStyle.Success);
  if (cfg.buttonEmoji) { try { btn.setEmoji(cfg.buttonEmoji); } catch { /* emoji inválido */ } }
  const payload = buildMessage(cfg.panel, buildContext({ guild }), { components: [new ActionRowBuilder().addComponents(btn)] });
  if (cfg.panelMessageId) {
    const existing = await channel.messages.fetch(cfg.panelMessageId).catch(() => null);
    if (existing) { await existing.edit(payload); return existing; }
  }
  const msg = await channel.send(payload);
  settings.patchInternal(guild.id, 'verification', { panelMessageId: msg.id });
  return msg;
}

function isVerified(member, cfg) {
  if (cfg.verifiedRoles.length) return cfg.verifiedRoles.every((r) => member.roles.cache.has(r));
  return !cfg.removeRoles.some((r) => member.roles.cache.has(r));
}

async function complete(member, cfg) {
  const missing = cfg.verifiedRoles.filter((r) => !member.roles.cache.has(r) && member.guild.roles.cache.get(r)?.editable);
  if (missing.length) await member.roles.add(missing, 'Verificação concluída');
  const extra = cfg.removeRoles.filter((r) => member.roles.cache.has(r));
  if (extra.length) await member.roles.remove(extra, 'Verificação concluída').catch(() => null);
  await logs.log(member.guild, 'memberJoin', { title: 'Membro verificado', summary: `${member.user.username} (${member.id}) passou na verificação.`, actorId: member.id }).catch(() => null);
}

const ephemeral = (content) => ({ embeds: [content], flags: MessageFlags.Ephemeral });

async function handleStart(interaction) {
  const { guild, member } = interaction;
  if (!settings.isEnabled(guild.id, 'verification')) return interaction.reply(ephemeral(quick.error('A verificação está desligada neste servidor.')));
  const cfg = settings.get(guild.id, 'verification');
  if (isVerified(member, cfg)) return interaction.reply(ephemeral(quick.success('Você já está verificado(a)!')));
  const key = `${guild.id}:${member.id}`;
  const fail = failures.get(key);
  if (fail?.until > Date.now()) {
    return interaction.reply(ephemeral(quick.error(`Muitas tentativas erradas. Tente de novo <t:${Math.ceil(fail.until / 1000)}:R>.`)));
  }
  if (!cfg.captcha) {
    await complete(member, cfg);
    return interaction.reply(ephemeral(quick.success('Pronto! Você foi verificado(a). Bem-vindo(a)!')));
  }
  const code = captcha.randomCode();
  pending.set(key, { code, expires: Date.now() + CODE_TTL, attempts: 0 });
  const file = new AttachmentBuilder(captcha.render(code), { name: 'captcha.png' });
  const embed = new EmbedBuilder().setColor(0x22c55e).setTitle('Verificação')
    .setDescription('Digite o código da imagem (5 letras/números, sem diferença entre maiúsculas e minúsculas).\nClique em **Digitar código** abaixo.')
    .setImage('attachment://captcha.png');
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('vf:answer').setLabel('Digitar código').setEmoji('⌨️').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('vf:start').setLabel('Outra imagem').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
  );
  const payload = { embeds: [embed], files: [file], components: [row], flags: MessageFlags.Ephemeral };
  // "Outra imagem" vem de uma mensagem efêmera: atualiza a mesma mensagem.
  if (interaction.message?.flags?.has(MessageFlags.Ephemeral)) return interaction.update({ embeds: [embed], files: [file], components: [row], attachments: [] });
  return interaction.reply(payload);
}

async function handleAnswerButton(interaction) {
  const modal = new ModalBuilder().setCustomId('vf:submit').setTitle('Verificação').addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('code').setLabel('Código da imagem').setStyle(TextInputStyle.Short).setMinLength(4).setMaxLength(8).setRequired(true)),
  );
  return interaction.showModal(modal);
}

async function handleSubmit(interaction) {
  const { guild, member } = interaction;
  const cfg = settings.get(guild.id, 'verification');
  const key = `${guild.id}:${member.id}`;
  const state = pending.get(key);
  if (!state || state.expires < Date.now()) {
    pending.delete(key);
    return interaction.reply(ephemeral(quick.error('O código expirou. Clique em **Verificar** de novo.')));
  }
  const answer = interaction.fields.getTextInputValue('code').trim().toUpperCase().replace(/\s/g, '');
  if (answer !== state.code) {
    state.attempts += 1;
    if (state.attempts >= MAX_ATTEMPTS) {
      pending.delete(key);
      const count = (failures.get(key)?.count || 0) + 1;
      failures.set(key, { count, until: Date.now() + COOLDOWN });
      if (count >= 3) {
        await alert(guild, { title: 'Falhas na verificação', description: `<@${member.id}> (${member.user.username}) errou o captcha ${count * MAX_ATTEMPTS} vezes. Pode ser uma conta automática.`, targetId: member.id, color: 0xf97316 });
      }
      return interaction.reply(ephemeral(quick.error('Código errado 3 vezes. Espere 5 minutos e tente de novo.')));
    }
    return interaction.reply(ephemeral(quick.error(`Código errado. Você ainda tem ${MAX_ATTEMPTS - state.attempts} tentativa(s): clique em **Digitar código** de novo.`)));
  }
  pending.delete(key);
  failures.delete(key);
  try {
    await complete(member, cfg);
  } catch (err) {
    logger.warn(`Não foi possível dar o cargo de verificado em ${guild.name}: ${err.message}`);
    return interaction.reply(ephemeral(quick.error('Código certo, mas não consegui te dar o cargo. Avise a equipe: o cargo do bot precisa estar acima do cargo de verificado.')));
  }
  return interaction.reply(ephemeral(quick.success('Pronto! Você foi verificado(a). Bem-vindo(a)!')));
}

/** Expulsa quem não se verificou a tempo (chamado pelo agendador a cada minuto). */
async function sweep(guilds) {
  for (const guild of guilds) {
    if (!settings.isEnabled(guild.id, 'verification')) continue;
    const cfg = settings.get(guild.id, 'verification');
    if (!cfg.kickAfterMinutes) continue;
    const limit = Date.now() - cfg.kickAfterMinutes * 60_000;
    // Só olha quem entrou nas últimas 24 h além do prazo, para não varrer membros antigos.
    const late = guild.members.cache.filter((m) => !m.user.bot && m.joinedTimestamp && m.joinedTimestamp < limit && m.joinedTimestamp > limit - 86_400_000 && !isVerified(m, cfg) && m.kickable);
    for (const m of late.values()) {
      await m.send(`Você foi removido(a) de **${guild.name}** porque não fez a verificação em ${cfg.kickAfterMinutes} minuto(s). Pode entrar de novo quando quiser.`).catch(() => null);
      await m.kick('Verificação: não se verificou a tempo').catch(() => null);
    }
  }
  const now = Date.now();
  for (const [k, v] of pending) if (v.expires < now) pending.delete(k);
  for (const [k, v] of failures) if (v.until < now - 60 * 60_000) failures.delete(k);
}

module.exports = { publishPanel, handleStart, handleAnswerButton, handleSubmit, sweep, isVerified, _pending: pending };
