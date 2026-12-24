'use strict';

const { z } = require('zod');
const { MAX, DASHBOARD_MODULES, LOG_TYPES, FEATURE_MODULES, LANGUAGES } = require('../config/constants');
const { isValidTimezone } = require('../utils/time');

const blankToUndef = (v) => (v === '' || v === null ? undefined : v);
const opt = (schema) => z.preprocess(blankToUndef, schema.optional());

const snowflake = z.string().regex(/^\d{15,25}$/, 'ID do Discord inválido');
const nullableSnowflake = z.preprocess((v) => (v === '' || v === undefined ? null : v), snowflake.nullable());
const snowflakeList = (max = 50) => z.array(snowflake).max(max).default([]);
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (use #RRGGBB)');

// http(s) URL or a single placeholder such as {user.avatar}
const urlOrPlaceholder = z.string().max(2048).refine(
  (v) => /^\{[\w.]+\}$/.test(v) || /^https?:\/\/[^\s]+$/i.test(v),
  'URL inválida (use http:// ou https://)',
);
const httpUrl = z.string().max(2048).regex(/^https?:\/\/[^\s]+$/i, 'URL inválida (use http:// ou https://)');
const emoji = z.string().max(64);

const embedSchema = z.object({
  title: opt(z.string().max(256)),
  url: opt(httpUrl),
  description: opt(z.string().max(4096)),
  color: opt(hexColor),
  author: opt(z.object({ name: opt(z.string().max(256)), icon_url: opt(urlOrPlaceholder), url: opt(httpUrl) })),
  thumbnail: opt(urlOrPlaceholder),
  image: opt(urlOrPlaceholder),
  footer: opt(z.object({ text: opt(z.string().max(2048)), icon_url: opt(urlOrPlaceholder) })),
  timestamp: z.boolean().optional().default(false),
  fields: z.array(z.object({
    name: z.string().min(1, 'Nome do campo obrigatório').max(256),
    value: z.string().min(1, 'Valor do campo obrigatório').max(1024),
    inline: z.boolean().optional().default(false),
  })).max(MAX.fields).optional().default([]),
});

const linkButton = z.object({
  label: z.string().min(1).max(80),
  url: httpUrl,
  emoji: opt(emoji),
});

function embedLength(e) {
  return (e.title || '').length + (e.description || '').length + (e.author?.name || '').length + (e.footer?.text || '').length
    + (e.fields || []).reduce((n, f) => n + f.name.length + f.value.length, 0);
}

const messagePayload = z.object({
  content: z.preprocess((v) => v ?? '', z.string().max(2000)),
  embeds: z.array(embedSchema).max(MAX.embeds).default([]),
  buttons: z.array(linkButton).max(MAX.buttons).default([]),
}).superRefine((p, ctx) => {
  const hasEmbedContent = p.embeds.some((e) => e.title || e.description || e.image || e.thumbnail || e.author?.name || e.footer?.text || e.fields.length);
  if (!p.content.trim() && !hasEmbedContent) {
    ctx.addIssue({ code: 'custom', message: 'A mensagem precisa ter conteúdo ou pelo menos um embed preenchido.' });
  }
  const total = p.embeds.reduce((n, e) => n + embedLength(e), 0);
  if (total > 6000) ctx.addIssue({ code: 'custom', message: `Os embeds excedem 6000 caracteres no total (${total}).` });
});

// ───────────────────────── Settings per module ─────────────────────────
/** Pergunta da whitelist: texto livre ou escolha (com a resposta certa opcional, para a nota). */
const whitelistQuestion = z.object({
  type: z.enum(['text', 'choice']),
  text: z.string().trim().min(3, 'Escreva a pergunta').max(300),
  paragraph: z.boolean().default(false),
  minLength: z.number().int().min(0).max(1000).default(0),
  options: z.array(z.string().trim().min(1).max(100)).max(25).default([]),
  correct: z.number().int().min(0).max(24).nullable().default(null),
}).superRefine((q, ctx) => {
  if (q.type !== 'choice') return;
  if (q.options.length < 2) ctx.addIssue({ code: 'custom', path: ['options'], message: `A pergunta "${q.text.slice(0, 40)}" precisa de pelo menos 2 opções.` });
  if (q.correct !== null && q.correct >= q.options.length) ctx.addIssue({ code: 'custom', path: ['correct'], message: `Resposta certa inválida em "${q.text.slice(0, 40)}".` });
});

const settings = {
  general: z.object({
    prefix: z.string().min(1).max(5).regex(/^\S+$/, 'O prefixo não pode conter espaços'),
    language: z.enum(Object.keys(LANGUAGES)),
    timezone: z.string().refine(isValidTimezone, 'Fuso horário inválido'),
    color: hexColor,
    adminRoles: snowflakeList(),
    modRoles: snowflakeList(),
    mainChannel: nullableSnowflake,
    rulesChannel: nullableSnowflake,
    embedStyle: z.object({ enabled: z.boolean(), header: z.boolean(), footerText: z.string().trim().max(80), timestamp: z.boolean(), thumbnail: z.boolean(), banner: z.boolean().default(true), layout: z.enum(['box', 'classic']).default('box'), boxStyle: z.enum(['clean', 'full']).default('clean') }),
  }),
  modules: z.object(Object.fromEntries(Object.keys(FEATURE_MODULES).map((k) => [k, z.boolean()]))),
  welcome: z.object({
    joinChannel: nullableSnowflake,
    joinMessage: messagePayload,
    leaveChannel: nullableSnowflake,
    leaveMessage: messagePayload,
    dmEnabled: z.boolean(),
    dmMessage: messagePayload,
  }),
  logs: z.object({
    channels: z.object(Object.fromEntries(Object.keys(LOG_TYPES).map((k) => [k, nullableSnowflake.optional()]))).default({}),
    enabled: z.object(Object.fromEntries(Object.keys(LOG_TYPES).map((k) => [k, z.boolean().optional()]))).default({}),
    ignoredChannels: snowflakeList(100),
    ignoreBots: z.boolean(),
  }),
  moderation: z.object({
    dmOnAction: z.boolean(),
    requireReason: z.boolean(),
    warnThresholds: z.array(z.object({
      count: z.number().int().min(1).max(100),
      action: z.enum(['timeout', 'kick', 'ban']),
      duration: opt(z.string().max(20)),
    })).max(10).default([]),
    appealMessage: z.preprocess((v) => v ?? '', z.string().max(500)),
  }),
  tickets: z.object({
    maxOpenPerUser: z.number().int().min(1).max(20),
    transcriptChannel: nullableSnowflake,
    ratingEnabled: z.boolean(),
    ratingChannel: nullableSnowflake,
    requireCloseReason: z.boolean(),
    allowMemberClose: z.boolean(),
    closeDelaySeconds: z.number().int().min(0).max(300),
    dmTranscript: z.boolean(),
    pingSupport: z.boolean(),
    pingOpener: z.boolean(),
    blacklistRoles: snowflakeList(),
    greetMessage: z.string().trim().min(1, 'Escreva a mensagem de saudação').max(1500),
    staffCallCooldownMinutes: z.number().int().min(1).max(240),
    quickReplies: z.array(z.object({ label: z.string().trim().min(1, 'Dê um nome para cada resposta').max(80), content: z.string().trim().min(1, 'Escreva o texto de cada resposta').max(1500) })).max(25),
  }),
  registration: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().min(1).max(80),
    buttonEmoji: z.preprocess((v) => v ?? '', z.string().max(64)),
    reviewChannel: nullableSnowflake,
    requireApproval: z.boolean(),
    requiredApprovals: z.number().int().min(1).max(10),
    reviewerRoles: snowflakeList(),
    approvedRoles: snowflakeList(),
    removeRolesOnApprove: snowflakeList(),
    visitorRoles: snowflakeList(),
    rejectAction: z.enum(['none', 'kick']),
    dmResult: z.boolean(),
    allowReapply: z.boolean(),
    reapplyCooldownMinutes: z.number().int().min(0).max(100000),
    nicknameFormat: z.preprocess((v) => v ?? '', z.string().max(64)),
  }),
  ai: z.object({
    replyOnMention: z.boolean(),
    answerChannels: snowflakeList(25),
    instructions: z.preprocess((v) => v ?? '', z.string().max(1500, 'As instruções podem ter no máximo 1500 caracteres.')),
    knowledge: z.preprocess((v) => v ?? '', z.string().max(12000, 'A base de conhecimento pode ter no máximo 12000 caracteres.')),
    analyzeEnabled: z.boolean(),
    analyzeChannels: snowflakeList(50),
    ignoredRoles: snowflakeList(),
    alertChannel: nullableSnowflake,
    alertRoles: snowflakeList(10),
    deleteFlagged: z.boolean(),
    staffRoles: snowflakeList(),
    dailyLimit: z.number().int().min(1, 'O limite diário precisa ser pelo menos 1.').max(5000, 'O limite diário pode ser no máximo 5000.'),
    userCooldownSeconds: z.number().int().min(0).max(3600),
  }).superRefine((d, ctx) => {
    if (d.analyzeEnabled && !d.alertChannel) ctx.addIssue({ code: 'custom', path: ['alertChannel'], message: 'Escolha o canal de alertas para ligar a análise de mensagens.' });
  }),
  automod: (() => {
    const action = z.enum(['delete', 'warn', 'timeout', 'kick', 'ban']);
    const rule = (extra = {}) => z.object({ enabled: z.boolean(), action, ...extra });
    return z.object({
      ignoredRoles: snowflakeList(),
      ignoredChannels: snowflakeList(100),
      timeoutMinutes: z.number().int().min(1).max(40320),
      notifyUser: z.boolean(),
      spam: rule({ messages: z.number().int().min(3).max(30), seconds: z.number().int().min(2).max(60) }),
      duplicates: rule({ count: z.number().int().min(2).max(20) }),
      invites: rule(),
      links: rule({ allowed: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Domínio inválido (ex.: youtube.com)')).max(100).default([]) }),
      words: rule({ list: z.array(z.string().trim().min(1).max(60)).max(500).default([]) }),
      caps: rule({ percent: z.number().int().min(30).max(100), minLength: z.number().int().min(4).max(500) }),
      mentions: rule({ max: z.number().int().min(1).max(50) }),
      emojis: rule({ max: z.number().int().min(1).max(100) }),
      scam: rule().default({ enabled: true, action: 'timeout' }),
      newlines: rule({ max: z.number().int().min(3).max(100) }).default({ enabled: false, max: 15, action: 'delete' }),
    });
  })(),
  antiraid: z.object({
    alertChannel: nullableSnowflake,
    alertRoles: snowflakeList(10),
    joinLimit: z.number().int().min(3).max(200),
    joinSeconds: z.number().int().min(3).max(600),
    raidAction: z.enum(['none', 'timeout', 'kick', 'ban']),
    raidMinutes: z.number().int().min(1).max(1440),
    lockChannels: z.boolean(),
    minAccountAgeDays: z.number().int().min(0).max(365),
    youngAccountAction: z.enum(['timeout', 'kick', 'ban']),
    noAvatarAction: z.enum(['none', 'timeout', 'kick']),
    lockdown: z.object({ at: z.number(), by: z.string().max(100), channels: z.array(z.string()).max(500) }).nullable().default(null),
  }),
  antinuke: z.object({
    alertChannel: nullableSnowflake,
    whitelist: snowflakeList(50),
    limit: z.number().int().min(1).max(50),
    seconds: z.number().int().min(3).max(600),
    punishment: z.enum(['strip', 'kick', 'ban']),
    watchChannelDelete: z.boolean(),
    watchRoleDelete: z.boolean(),
    watchBans: z.boolean(),
    watchKicks: z.boolean(),
    watchChannelCreate: z.boolean(),
    watchWebhooks: z.boolean(),
    blockBots: z.boolean(),
    watchDangerousPerms: z.boolean().default(true),
  }),
  levels: z.object({
    xpMin: z.number().int().min(0).max(1000),
    xpMax: z.number().int().min(0).max(1000),
    cooldownSeconds: z.number().int().min(0).max(3600),
    voiceXpPerMinute: z.number().int().min(0).max(100),
    ignoredChannels: snowflakeList(100),
    ignoredRoles: snowflakeList(),
    multipliers: z.array(z.object({ roleId: snowflake, multiplier: z.number().min(0).max(10) })).max(20).default([]),
    rewards: z.array(z.object({ level: z.number().int().min(1).max(1000), roleId: snowflake })).max(50).default([]),
    stackRewards: z.boolean(),
    announce: z.enum(['same', 'channel', 'dm', 'off']),
    announceChannel: nullableSnowflake,
    levelUpMessage: z.string().min(1).max(500),
    publicLeaderboard: z.boolean(),
  }).superRefine((d, ctx) => {
    if (d.xpMin > d.xpMax) ctx.addIssue({ code: 'custom', path: ['xpMin'], message: 'O XP mínimo não pode ser maior que o máximo.' });
    if (d.announce === 'channel' && !d.announceChannel) ctx.addIssue({ code: 'custom', path: ['announceChannel'], message: 'Escolha o canal dos avisos de nível.' });
  }),
  tempVoice: z.object({
    hubChannels: snowflakeList(10),
    category: nullableSnowflake,
    nameTemplate: z.string().trim().min(1).max(90),
    userLimit: z.number().int().min(0).max(99),
    ownerManage: z.boolean(),
  }),
  counters: z.object({
    items: z.array(z.object({
      channelId: z.string().regex(/^\d{15,25}$/, 'Escolha o canal do contador'),
      template: z.string().trim().min(1).max(90),
    })).max(10).default([]),
  }),
  invites: z.object({
    fakeAccountDays: z.number().int().min(0).max(365),
  }),
  starboard: z.object({
    channel: nullableSnowflake,
    emoji: z.string().trim().min(1).max(64),
    threshold: z.number().int().min(1).max(100),
    selfStar: z.boolean(),
    ignoredChannels: snowflakeList(100),
  }),
  birthdays: z.object({
    channel: nullableSnowflake,
    roleId: nullableSnowflake,
    message: z.string().trim().min(1).max(1000),
    hour: z.number().int().min(0).max(23),
  }),
  economy: z.object({
    currency: z.string().trim().min(1).max(30),
    emoji: z.string().trim().min(1).max(64),
    daily: z.number().int().min(0).max(1_000_000),
    workMin: z.number().int().min(0).max(1_000_000),
    workMax: z.number().int().min(0).max(1_000_000),
    workCooldownMinutes: z.number().int().min(1).max(10080),
    shop: z.array(z.object({
      name: z.string().trim().min(1).max(60),
      price: z.number().int().min(1).max(1_000_000_000),
      roleId: nullableSnowflake.optional(),
      description: z.preprocess((v) => v ?? '', z.string().max(200)),
    })).max(25).default([]),
  }).refine((e) => e.workMin <= e.workMax, { message: 'O ganho mínimo do trabalho não pode ser maior que o máximo.' }),
  giveaways: z.object({
    managerRoles: snowflakeList(),
    color: hexColor,
    emoji: z.string().min(1).max(64),
    dmWinners: z.boolean(),
    pingRole: nullableSnowflake,
  }),
  voiceStay: z.object({
    channel: nullableSnowflake,
  }),
  whitelist: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().trim().min(1).max(80),
    buttonEmoji: z.preprocess((v) => v ?? '', z.string().max(64)),
    reviewChannel: nullableSnowflake,
    reviewerRoles: snowflakeList(10),
    mentionReviewers: z.boolean(),
    mode: z.enum(['review', 'auto', 'hybrid']),
    minScore: z.number().int().min(0).max(100),
    approvedRoles: snowflakeList(10),
    removedRoles: snowflakeList(10),
    dmResult: z.boolean(),
    cooldownHours: z.number().int().min(0).max(720),
    maxAttempts: z.number().int().min(0).max(50),
    timeLimitMinutes: z.number().int().min(2).max(14),
    askGameId: z.boolean(),
    gameIdLabel: z.string().trim().min(1).max(100),
    gameIdNumeric: z.boolean(),
    questions: z.array(whitelistQuestion).max(25),
  }).superRefine((v, ctx) => {
    if (v.mode !== 'auto' && !v.questions.length && !v.askGameId) return;
    if ((v.mode === 'auto' || v.mode === 'hybrid') && !v.questions.some((q) => q.type === 'choice' && q.correct !== null)) {
      ctx.addIssue({ code: 'custom', path: ['mode'], message: 'Para aprovar ou reprovar sozinho, marque a resposta certa em pelo menos uma pergunta de escolha.' });
    }
  }),
  fivem: z.object({
    rename: z.boolean(),
    nicknameFormat: z.string().trim().min(1).max(60).refine((v) => /\{(nome|name|id)\}/i.test(v), 'Use {nome} e/ou {id} no formato do apelido.'),
    renameMode: z.enum(['always', 'first']),
    linkedRoles: snowflakeList(10),
    statusChannel: nullableSnowflake,
    statusMessageId: nullableSnowflake,
    serverName: z.string().trim().min(1).max(100),
    description: z.preprocess((v) => v ?? '', z.string().max(1000)),
    connect: z.preprocess((v) => v ?? '', z.string().trim().max(120)),
    endpoint: z.preprocess((v) => v ?? '', z.string().trim().max(120).refine((v) => !v || /^[a-z0-9.-]+(:\d{2,5})?$/i.test(v), 'Use só IP:porta, ex.: 123.45.67.89:30120')),
    restartTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido (use HH:mm)')).max(12),
    image: z.preprocess((v) => v ?? '', z.string().trim().max(500).refine((v) => !v || /^https:\/\//.test(v), 'A imagem precisa ser um link https://')),
    color: hexColor,
    requireWhitelist: z.boolean(),
    allowedRoles: snowflakeList(10),
    deniedMessage: z.string().trim().min(1).max(300),
    whitelistSync: z.boolean(),
  }),
  farm: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().trim().min(1).max(80),
    buttonEmoji: z.preprocess((v) => v ?? '', z.string().max(64)),
    category: nullableSnowflake,
    channelName: z.string().trim().min(1).max(60),
    staffRoles: snowflakeList(10),
    logChannel: nullableSnowflake,
    requireApproval: z.boolean(),
    period: z.enum(['daily', 'weekly', 'monthly']),
    resetDay: z.number().int().min(1).max(7),
    items: z.array(z.object({
      name: z.string().trim().min(1, 'Dê um nome para cada item').max(50),
      emoji: z.preprocess((v) => v ?? '', z.string().max(64)),
      goal: z.number().int().min(0).max(10_000_000),
    })).min(1, 'Cadastre pelo menos um item de farm').max(25)
      .refine((l) => new Set(l.map((i) => i.name.toLowerCase())).size === l.length, 'Há dois itens com o mesmo nome'),
    lastPeriodStart: z.number().nullable().optional(),
  }),
  actions: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().trim().min(1).max(80),
    buttonEmoji: z.preprocess((v) => v ?? '', z.string().max(64)),
    actionsChannel: nullableSnowflake,
    logChannel: nullableSnowflake,
    creatorRoles: snowflakeList(10),
    managerRoles: snowflakeList(10),
    mentionRole: nullableSnowflake,
    sizes: z.object(Object.fromEntries(['small', 'medium', 'large'].map((k) => [k, z.object({
      label: z.string().trim().min(1).max(30),
      max: z.number().int().min(0).max(100),
      names: z.array(z.string().trim().min(1).max(80)).max(25),
    })]))),
  }),
  chest: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    showStock: z.boolean(),
    logChannel: nullableSnowflake,
    allowedRoles: snowflakeList(10),
    withdrawRoles: snowflakeList(10),
    managerRoles: snowflakeList(10),
    withdrawNeedsNote: z.boolean(),
    allowNegative: z.boolean(),
  }),
  sales: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().trim().min(1).max(80),
    buttonEmoji: z.preprocess((v) => v ?? '', z.string().max(64)),
    logChannel: nullableSnowflake,
    allowedRoles: snowflakeList(10),
    managerRoles: snowflakeList(10),
    currency: z.string().trim().max(5),
    commissionPercent: z.number().min(0).max(100),
    products: z.array(z.object({
      name: z.string().trim().min(2, 'Dê um nome para cada produto').max(60),
      emoji: z.preprocess((v) => v ?? '', z.string().max(64)),
      price: z.number().int().min(0).max(1e12),
    })).max(24).refine((l) => new Set(l.map((i) => i.name.toLowerCase())).size === l.length, 'Há dois produtos com o mesmo nome'),
    allowCustomProduct: z.boolean(),
    requireBuyer: z.boolean(),
    requireValue: z.boolean(),
    useChest: z.boolean(),
    allowWithoutStock: z.boolean(),
  }),
  store: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    category: nullableSnowflake,
    channelName: z.string().trim().min(1).max(60),
    staffRoles: snowflakeList(10),
    logChannel: nullableSnowflake,
    currency: z.string().trim().max(5),
    pixKey: z.string().trim().max(120),
    pixName: z.string().trim().max(80),
    pixAuto: z.boolean().default(false),
    pixMinutes: z.number().int().min(10).max(1440).default(30),
    instructions: z.string().trim().max(1500),
    customerRoles: snowflakeList(10),
    maxOpenPerUser: z.number().int().min(1).max(5),
    products: z.array(z.object({
      name: z.string().trim().min(2, 'Dê um nome para cada produto').max(80),
      emoji: z.preprocess((v) => v ?? '', z.string().max(64)),
      price: z.number().min(0).max(1e9),
      description: z.preprocess((v) => v ?? '', z.string().trim().max(100)),
      stock: z.number().int().min(0).max(1e9).nullable(),
      maxQuantity: z.number().int().min(1).max(1000),
      roles: snowflakeList(5),
      delivery: z.preprocess((v) => v ?? '', z.string().trim().max(1500)),
      botPlan: z.preprocess((v) => v || null, z.enum(['none', 'basic', 'pro', 'premium', 'exclusive', 'chatbot']).nullable()).default(null),
      botDays: z.preprocess((v) => (v === '' || v === undefined || v === null ? 30 : Number(v)), z.number().int().min(1).max(3650)).default(30),
      enabled: z.boolean(),
    })).max(25).refine((l) => new Set(l.map((i) => i.name.toLowerCase())).size === l.length, 'Há dois produtos com o mesmo nome'),
  }),
  polls: z.object({
    managerRoles: snowflakeList(10),
    voterRoles: snowflakeList(10),
    pingRole: nullableSnowflake,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }),
  events: z.object({
    managerRoles: snowflakeList(10),
    allowedRoles: snowflakeList(10),
    pingRole: nullableSnowflake,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    reminderMinutes: z.number().int().min(0).max(1440),
    dmReminder: z.boolean(),
    removeRoleAtEnd: z.boolean(),
  }),
  teams: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    showOnDuty: z.boolean(),
    allowedRoles: snowflakeList(10),
    managerRoles: snowflakeList(10),
    onDutyRole: nullableSnowflake,
    logChannel: nullableSnowflake,
    maxHours: z.number().int().min(0).max(48),
  }),
  reviews: z.object({
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().trim().min(1).max(80),
    showAverage: z.boolean(),
    reviewsChannel: nullableSnowflake,
    requireComment: z.boolean(),
    askAbout: z.boolean(),
    aboutLabel: z.string().trim().min(1).max(45),
    cooldownDays: z.number().int().min(0).max(365),
    rewardRole: nullableSnowflake,
  }),
  reports: z.object({
    channel: nullableSnowflake,
    frequency: z.enum(['off', 'daily', 'weekly', 'monthly']),
    weekday: z.number().int().min(1).max(7),
    hour: z.number().int().min(0).max(23),
    mentionRole: nullableSnowflake,
    attachCsv: z.boolean(),
    lastSentKey: z.string().max(20).nullable(),
  }),
  verification: z.object({
    channel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().min(1).max(80),
    buttonEmoji: z.preprocess((v) => v ?? '', z.string().max(64)),
    captcha: z.boolean(),
    verifiedRoles: snowflakeList(10),
    removeRoles: snowflakeList(10),
    kickAfterMinutes: z.number().int().min(0).max(10080),
  }),
  suggestions: z.object({
    channel: nullableSnowflake,
    panelChannel: nullableSnowflake,
    panelMessageId: nullableSnowflake,
    panel: messagePayload,
    buttonLabel: z.string().min(1).max(80),
    buttonEmoji: z.preprocess((v) => v ?? '', z.string().max(64)),
    reviewerRoles: snowflakeList(),
    createThread: z.boolean(),
    allowAnonymous: z.boolean(),
    dmOnDecision: z.boolean(),
  }),
  autoroles: z.object({
    humanRoles: snowflakeList(20),
    botRoles: snowflakeList(20),
  }),
  messages: z.object({
    allowDirectMessages: z.boolean(),
  }),
};

// ───────────────────────── Entities ─────────────────────────
const ticketQuestion = z.object({
  label: z.string().min(1).max(45),
  placeholder: opt(z.string().max(100)),
  style: z.enum(['short', 'paragraph']).default('short'),
  required: z.boolean().default(true),
  min_length: z.number().int().min(0).max(4000).default(0),
  max_length: z.number().int().min(1).max(4000).default(400),
});

const ticketPanel = z.object({
  name: z.string().min(1).max(60),
  channel_id: nullableSnowflake,
  style: z.enum(['buttons', 'select']),
  placeholder: opt(z.string().max(150)),
  message: messagePayload,
});

const ticketCategory = z.object({
  name: z.string().min(1).max(80),
  description: opt(z.string().max(100)),
  emoji: opt(emoji),
  button_style: z.enum(['Primary', 'Secondary', 'Success', 'Danger']),
  parent_id: nullableSnowflake,
  support_roles: snowflakeList(25),
  welcome: messagePayload,
  questions: z.array(ticketQuestion).max(MAX.ticketQuestions).default([]),
  naming: z.string().min(1).max(90).regex(/^[\w\-{}.]+$/, 'Use apenas letras, números, - _ e variáveis {number} {user} {category}'),
  position: z.number().int().min(0).max(100).default(0),
});

const registrationQuestions = z.array(ticketQuestion).max(MAX.registrationQuestions);

const rolePanel = z.object({
  id: z.number().int().optional(),
  name: z.string().min(1).max(60),
  channel_id: nullableSnowflake,
  type: z.enum(['buttons', 'select', 'reactions']),
  mode: z.enum(['toggle', 'unique', 'add', 'remove']),
  message: messagePayload,
  roles: z.array(z.object({
    role_id: snowflake,
    label: opt(z.string().max(80)),
    emoji: opt(emoji),
    description: opt(z.string().max(100)),
    style: z.enum(['Primary', 'Secondary', 'Success', 'Danger']).default('Secondary'),
  })).min(1, 'Adicione pelo menos um cargo').max(MAX.rolePanelRoles),
});

const setOption = z.object({
  label: z.string().trim().min(1, 'Informe o nome de cada cargo do set').max(80),
  tag: z.string().trim().max(12, 'A tag pode ter no máximo 12 caracteres').default(''),
  role_id: snowflake,
  emoji: opt(emoji),
  description: opt(z.string().max(100)),
});

const setSetup = z.object({
  options: z.array(setOption).max(25, 'Máximo de 25 cargos por set (limite do Discord)').default([]),
  rename: z.boolean().default(true),
  nickname_format: z.string().trim().max(64).default('{tag} | {nome}'),
  name_label: z.string().trim().min(1).max(45).default('Nome'),
  name_max: z.number().int().min(2).max(32).default(24),
  id_enabled: z.boolean().default(true),
  id_label: z.string().trim().min(1).max(45).default('ID'),
  id_numeric: z.boolean().default(true),
  role_label: z.string().trim().min(1).max(45).default('Cargo'),
  recruiter_enabled: z.boolean().default(true),
  recruiter_required: z.boolean().default(true),
  recruiter_label: z.string().trim().min(1).max(45).default('Quem te recrutou?'),
  remove_other_options: z.boolean().default(true),
});

const form = z.object({
  id: z.number().int().optional(),
  name: z.string().min(1, 'Informe o nome do formulário').max(60),
  channel_id: nullableSnowflake,
  message: messagePayload,
  button: z.object({
    label: z.string().min(1).max(80).default('Preencher formulário'),
    emoji: opt(emoji),
    style: z.enum(['Primary', 'Secondary', 'Success', 'Danger']).default('Primary'),
  }),
  modal_title: opt(z.string().max(45)),
  kind: z.enum(['form', 'set']).default('form'),
  questions: z.array(ticketQuestion).max(MAX.formQuestions, 'Máximo de 5 perguntas por formulário (limite do Discord)'),
  mode: z.enum(['notify', 'approval']),
  review_channel_id: nullableSnowflake,
  reviewer_roles: snowflakeList(25),
  mention_reviewers: z.boolean().default(true),
  approved_roles: snowflakeList(25),
  removed_roles: snowflakeList(25),
  dm_result: z.boolean().default(true),
  cooldown_minutes: z.number().int().min(0).max(525600).default(0),
  enabled: z.boolean().default(true),
  absence: z.object({
    enabled: z.boolean().default(false),
    role_id: nullableSnowflake,
    start_question: z.number().int().min(0).max(MAX.formQuestions - 1).default(0),
    end_question: z.number().int().min(0).max(MAX.formQuestions - 1).default(1),
    return_message: opt(z.string().max(1500)),
  }).default({ enabled: false, role_id: null, start_question: 0, end_question: 1 }),
  setup: setSetup.prefault({}),
});

const sendMessage = z.object({
  channel_id: snowflake,
  payload: messagePayload,
});

const scheduleMessage = z.object({
  channel_ids: z.array(snowflake).min(1).max(25),
  payload: messagePayload,
  mention: opt(z.string().regex(/^(everyone|here|\d{15,25})$/)),
  run_at: z.string().min(10, 'Data inválida'),
  repeat_minutes: z.number().int().min(0).max(525600).default(0),
});

const autoMessage = z.object({
  id: z.number().int().optional(),
  name: z.string().trim().min(1, 'Dê um nome à mensagem automática').max(60),
  channel_ids: z.array(snowflake).min(1, 'Selecione pelo menos um canal').max(10, 'No máximo 10 canais'),
  payload: messagePayload,
  mention: opt(z.string().regex(/^(everyone|here|\d{15,25})$/)),
  schedule: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('weekly'),
      days: z.array(z.number().int().min(1).max(7)).min(1, 'Escolha pelo menos um dia da semana').max(7),
      times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido (use HH:MM)')).min(1, 'Adicione pelo menos um horário').max(12, 'No máximo 12 horários por dia'),
    }),
    z.object({ type: z.literal('interval'), minutes: z.number().int().min(5, 'O intervalo mínimo é de 5 minutos').max(43200) }),
  ]),
  delete_previous: z.boolean().default(false),
  enabled: z.boolean().default(true),
});

const announcement = z.object({
  title: z.string().min(1).max(100),
  channel_ids: z.array(snowflake).min(1, 'Selecione pelo menos um canal').max(25),
  payload: messagePayload,
  mention: opt(z.string().regex(/^(everyone|here|\d{15,25})$/)),
  schedule_at: opt(z.string()),
  repeat_minutes: z.number().int().min(0).max(525600).default(0),
});

const template = z.object({
  id: z.number().int().optional(),
  name: z.string().min(1).max(60),
  payload: messagePayload,
});

const directMessage = z.object({
  user_id: snowflake,
  payload: messagePayload,
});

const permissionEntry = z.object({
  role_id: snowflake,
  modules: z.array(z.enum(Object.keys(DASHBOARD_MODULES).filter((m) => m !== 'permissions'))).min(1, 'Selecione pelo menos um módulo'),
});

const moderationAction = z.object({
  action: z.enum(['ban', 'unban', 'kick', 'timeout', 'untimeout', 'warn']),
  user_id: snowflake,
  reason: opt(z.string().max(500)),
  duration: opt(z.string().max(20)),
  delete_days: z.number().int().min(0).max(7).optional(),
});

const tempRole = z.object({
  user_id: snowflake,
  role_id: snowflake,
  duration: z.string().min(1).max(20),
});

const decision = z.object({
  status: z.enum(['approved', 'rejected']),
  reason: opt(z.string().max(500)),
});

const customCommand = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().toLowerCase().min(1).max(60).transform((v) => v.replace(/\s+/g, ' ')),
  aliases: z.array(z.string().trim().toLowerCase().min(1).max(60).transform((v) => v.replace(/\s+/g, ' '))).max(10).default([]),
  trigger: z.enum(['command', 'exact', 'contains']),
  response: messagePayload,
  allowed_roles: snowflakeList(20),
  allowed_channels: snowflakeList(50),
  delete_trigger: z.boolean().default(false),
  reply: z.boolean().default(true),
  enabled: z.boolean().default(true),
}).superRefine((c, ctx) => {
  // Comando (!nome): uma palavra só. Respostas automáticas podem ter frase (ex.: "bom dia").
  const re = c.trigger === 'command' ? /^[\p{L}\p{N}_-]{1,32}$/u : /^[^@#<>`]{1,60}$/u;
  for (const n of [c.name, ...c.aliases]) {
    if (!re.test(n)) ctx.addIssue({ code: 'custom', path: ['name'], message: c.trigger === 'command' ? `"${n}": comando precisa ser uma palavra só (letras, números, - ou _), até 32 caracteres.` : `"${n}": não use @, #, < > ou crase.` });
  }
});

const feed = z.object({
  id: z.number().int().positive().optional(),
  platform: z.enum(['youtube', 'twitch']),
  target: z.string().trim().min(2).max(200),
  channel_id: snowflake,
  mention_role: nullableSnowflake,
  message: z.string().trim().max(1000).default(''),
  enabled: z.boolean().default(true),
});

module.exports = {
  customCommand,
  feed,
  z,
  snowflake,
  messagePayload,
  settings,
  ticketPanel,
  ticketCategory,
  registrationQuestions,
  rolePanel,
  form,
  sendMessage,
  scheduleMessage,
  autoMessage,
  announcement,
  template,
  directMessage,
  permissionEntry,
  moderationAction,
  tempRole,
  decision,
};
