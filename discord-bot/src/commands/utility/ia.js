'use strict';

const { EmbedBuilder, ChannelType } = require('discord.js');
const ai = require('../../systems/ai');
const { quick } = require('../../utils/messageBuilder');
const { COLORS } = require('../../config/constants');

const chunks = (text, size = 4000) => {
  const out = [];
  for (let i = 0; i < text.length && out.length < 2; i += size) out.push(text.slice(i, i + size));
  return out;
};

module.exports = {
  name: 'ia',
  description: 'Assistente de inteligência artificial',
  descriptionEn: 'Artificial intelligence assistant',
  module: 'ai',
  cooldown: 5,
  subcommands: [
    {
      name: 'perguntar', description: 'Tire uma dúvida com a IA', descriptionEn: 'Ask the AI a question',
      options: [{ name: 'pergunta', type: 'string', description: 'Sua dúvida', required: true, maxLength: 1500 }],
    },
    {
      name: 'resumir', description: '(Equipe) Resume a conversa recente de um canal', descriptionEn: '(Staff) Summarizes recent messages',
      options: [
        { name: 'canal', type: 'channel', description: 'Canal (padrão: este)', channelTypes: [ChannelType.GuildText, ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.GuildAnnouncement] },
        { name: 'quantidade', type: 'integer', description: 'Quantas mensagens ler (5 a 100)', min: 5, max: 100 },
      ],
    },
    { name: 'responder', description: '(Equipe) Sugere uma resposta para este canal ou ticket', descriptionEn: '(Staff) Suggests a reply for this channel or ticket', options: [] },
    {
      name: 'analisar', description: '(Equipe) Analisa se uma mensagem quebra as regras', descriptionEn: '(Staff) Checks a message against the rules',
      options: [{ name: 'mensagem', type: 'string', description: 'Link ou ID da mensagem (deste canal)', required: true, maxLength: 200 }],
    },
  ],
  async execute(ctx) {
    const sub = ctx.subcommand;
    const staffOnly = sub !== 'perguntar';
    if (staffOnly && !ai.isStaff(ctx.member)) return ctx.reply({ embeds: [quick.error(ctx.t('ai.staffOnly'))] }, { ephemeral: true });
    if (!ai.isConfigured()) return ctx.reply({ embeds: [quick.error(ctx.t('ai.error.off'))] }, { ephemeral: true });
    await ctx.defer(staffOnly);

    try {
      if (sub === 'perguntar') {
        const question = ctx.getString('pergunta');
        const text = await ai.answer(ctx.guild, question);
        const embed = new EmbedBuilder().setColor(COLORS.primary).setAuthor({ name: question.slice(0, 250) }).setDescription(text.slice(0, 4000));
        return ctx.reply({ embeds: [embed] });
      }
      if (sub === 'resumir') {
        const channel = ctx.getChannel('canal') || ctx.channel;
        const text = await ai.summarize(ctx.guild, channel, ctx.getInteger('quantidade') || 50);
        const embeds = chunks(text).map((c, i) => new EmbedBuilder().setColor(COLORS.primary).setTitle(i ? null : ctx.t('ai.summaryTitle', { channel: channel.name })).setDescription(c));
        return ctx.reply({ embeds }, { ephemeral: true });
      }
      if (sub === 'responder') {
        const text = await ai.suggestReply(ctx.guild, ctx.channel);
        const embed = new EmbedBuilder().setColor(COLORS.primary).setTitle(ctx.t('ai.replyTitle')).setDescription(text.slice(0, 4000)).setFooter({ text: ctx.t('ai.replyHint') });
        return ctx.reply({ embeds: [embed] }, { ephemeral: true });
      }
      if (sub === 'analisar') {
        const id = String(ctx.getString('mensagem')).match(/(\d{15,25})\/?\s*$/)?.[1];
        const message = id ? await ctx.channel.messages.fetch(id).catch(() => null) : null;
        if (!message?.content) return ctx.reply({ embeds: [quick.error(ctx.t('ai.messageNotFound'))] }, { ephemeral: true });
        const flag = await ai.analyzeOne(ctx.guild, message);
        const description = flag
          ? ctx.t('ai.analysisFlag', { category: ai.CATEGORY_LABEL[flag.category], severity: ai.SEVERITY_LABEL[flag.severity].toLowerCase(), reason: flag.reason })
          : ctx.t('ai.analysisClean');
        const embed = new EmbedBuilder().setColor(flag ? COLORS.warning : COLORS.success).setTitle(ctx.t('ai.analysisTitle')).setDescription(`${description}\n\n[→](${message.url})`);
        return ctx.reply({ embeds: [embed] }, { ephemeral: true });
      }
    } catch (err) {
      return ctx.reply({ embeds: [quick.error(ai.errorText(ctx.guild.id, err))] }, { ephemeral: true });
    }
    return null;
  },
};
