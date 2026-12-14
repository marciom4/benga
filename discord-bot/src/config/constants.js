'use strict';

/** Dashboard modules — used for access control (panel permissions). */
const DASHBOARD_MODULES = {
  overview: 'Visão geral',
  settings: 'Configurações',
  tickets: 'Tickets',
  messages: 'Central de mensagens',
  announcements: 'Anúncios',
  registration: 'Registro',
  forms: 'Formulários',
  moderation: 'Moderação',
  logs: 'Logs',
  roles: 'Cargos',
  suggestions: 'Sugestões',
  ai: 'Inteligência artificial',
  protection: 'Proteção',
  levels: 'Níveis',
  giveaways: 'Sorteios',
  voice: 'Voz e contadores',
  activity: 'Atividade e convites',
  permissions: 'Permissões do painel',
  audit: 'Auditoria',
};

/** Feature toggles (settings.modules). */
const FEATURE_MODULES = {
  tickets: 'Tickets',
  registration: 'Registro',
  forms: 'Formulários',
  suggestions: 'Sugestões',
  moderation: 'Moderação',
  logs: 'Logs',
  welcome: 'Boas-vindas e saída',
  autoroles: 'Cargos automáticos',
  rolePanels: 'Cargos por botão/reação',
  tempRoles: 'Cargos temporários',
  prefixCommands: 'Comandos por prefixo',
  ai: 'Inteligência artificial',
  automod: 'Automod',
  antiraid: 'Anti-raid',
  antinuke: 'Anti-nuke',
  verification: 'Verificação (captcha)',
  levels: 'Níveis e XP',
  giveaways: 'Sorteios',
  tempVoice: 'Calls temporárias',
  counters: 'Canais contadores',
  invites: 'Rastreio de convites',
};

/** Log event types that can be routed to channels. */
const LOG_TYPES = {
  memberJoin: 'Entrada de membros',
  memberLeave: 'Saída de membros',
  messageDelete: 'Mensagens apagadas',
  messageUpdate: 'Mensagens editadas',
  memberRoles: 'Alterações de cargos',
  memberNickname: 'Alterações de apelidos',
  channelCreate: 'Criação de canais',
  channelDelete: 'Exclusão de canais',
  ban: 'Banimentos',
  kick: 'Expulsões',
  warn: 'Advertências',
  moderation: 'Outras ações de moderação',
  tickets: 'Tickets',
  registration: 'Registros',
  forms: 'Formulários',
  suggestions: 'Sugestões',
  admin: 'Alterações administrativas',
  protection: 'Automod e proteção',
  voice: 'Entradas e saídas de call',
  invites: 'Convites',
};

const LANGUAGES = { 'pt-BR': 'Português (Brasil)', 'en-US': 'English (US)' };

const COLORS = {
  primary: 0x22c55e,
  success: 0x22c55e,
  danger: 0xef4444,
  warning: 0xf59e0b,
  info: 0x3b82f6,
  muted: 0x64748b,
};

const MAX = {
  embeds: 10,
  fields: 25,
  buttons: 25,
  registrationQuestions: 10,
  formQuestions: 5,
  ticketQuestions: 5,
  ticketCategoriesPerPanel: 25,
  rolePanelRoles: 25,
};

const EMPTY_MESSAGE = () => ({ content: '', embeds: [], buttons: [] });

function defaultEmbed(title, description, color = '#22c55e') {
  return { content: '', embeds: [{ title, description, color, fields: [] }], buttons: [] };
}

/** Default settings for every module. Stored per guild in guild_settings. */
const DEFAULT_SETTINGS = {
  general: {
    prefix: '!',
    language: 'pt-BR',
    timezone: 'America/Sao_Paulo',
    color: '#22c55e',
    adminRoles: [],
    modRoles: [],
    mainChannel: null,
    rulesChannel: null,
  },
  modules: {
    tickets: true,
    registration: false,
    forms: true,
    suggestions: false,
    moderation: true,
    logs: true,
    welcome: false,
    autoroles: false,
    rolePanels: true,
    tempRoles: true,
    prefixCommands: false,
    ai: false,
    automod: false,
    antiraid: false,
    antinuke: false,
    verification: false,
    levels: false,
    giveaways: true,
    tempVoice: false,
    counters: false,
    invites: true,
  },
  welcome: {
    joinChannel: null,
    joinMessage: defaultEmbed('Bem-vindo(a), {user.name}!', 'Olá {user}, seja bem-vindo(a) ao **{server}**! Agora somos **{memberCount}** membros.'),
    leaveChannel: null,
    leaveMessage: defaultEmbed('Até logo!', '**{user.tag}** saiu do servidor. Agora somos **{memberCount}** membros.', '#64748b'),
    dmEnabled: false,
    dmMessage: defaultEmbed('Bem-vindo(a) ao {server}!', 'Leia as regras e aproveite sua estadia.'),
  },
  logs: {
    channels: {},
    enabled: {},
    ignoredChannels: [],
    ignoreBots: true,
  },
  moderation: {
    dmOnAction: true,
    requireReason: false,
    warnThresholds: [],
    appealMessage: '',
  },
  tickets: {
    maxOpenPerUser: 1,
    transcriptChannel: null,
    ratingEnabled: true,
    ratingChannel: null,
    requireCloseReason: false,
    allowMemberClose: true,
    closeDelaySeconds: 5,
    dmTranscript: true,
    pingSupport: true,
    pingOpener: true,
    blacklistRoles: [],
  },
  registration: {
    panelChannel: null,
    panelMessageId: null,
    panel: defaultEmbed('Registro', 'Clique no botão abaixo para iniciar seu registro no servidor.'),
    buttonLabel: 'Iniciar registro',
    buttonEmoji: '📝',
    reviewChannel: null,
    requireApproval: true,
    requiredApprovals: 1,
    reviewerRoles: [],
    approvedRoles: [],
    removeRolesOnApprove: [],
    visitorRoles: [],
    rejectAction: 'none',
    dmResult: true,
    allowReapply: true,
    reapplyCooldownMinutes: 60,
    nicknameFormat: '',
  },
  suggestions: {
    channel: null,
    panelChannel: null,
    panelMessageId: null,
    panel: defaultEmbed('Sugestões', 'Tem uma ideia para melhorar o servidor? Clique no botão abaixo!'),
    buttonLabel: 'Enviar sugestão',
    buttonEmoji: '💡',
    reviewerRoles: [],
    createThread: true,
    allowAnonymous: false,
    dmOnDecision: true,
  },
  autoroles: {
    humanRoles: [],
    botRoles: [],
  },
  messages: {
    allowDirectMessages: false,
  },
  ai: {
    // Respostas a dúvidas
    replyOnMention: true,
    answerChannels: [],
    instructions: '',
    knowledge: '',
    // Análise de mensagens
    analyzeEnabled: false,
    analyzeChannels: [],
    ignoredRoles: [],
    alertChannel: null,
    alertRoles: [],
    deleteFlagged: false,
    // Ajuda à equipe (/ia resumir, /ia responder, /ia analisar)
    staffRoles: [],
    // Limites
    dailyLimit: 200,
    userCooldownSeconds: 20,
  },
  // Automod: cada filtro tem uma ação: delete | warn | timeout | kick | ban (todas apagam a mensagem).
  automod: {
    ignoredRoles: [],
    ignoredChannels: [],
    timeoutMinutes: 10,
    notifyUser: true,
    spam: { enabled: true, messages: 6, seconds: 5, action: 'timeout' },
    duplicates: { enabled: true, count: 4, action: 'delete' },
    invites: { enabled: true, action: 'delete' },
    links: { enabled: false, allowed: ['youtube.com', 'youtu.be', 'tenor.com', 'giphy.com'], action: 'delete' },
    words: { enabled: false, list: [], action: 'delete' },
    caps: { enabled: false, percent: 70, minLength: 12, action: 'delete' },
    mentions: { enabled: true, max: 5, action: 'timeout' },
    emojis: { enabled: false, max: 12, action: 'delete' },
  },
  antiraid: {
    alertChannel: null,
    alertRoles: [],
    joinLimit: 10,
    joinSeconds: 15,
    raidAction: 'timeout', // o que fazer com quem entra durante o modo raid: timeout | kick | ban | none
    raidMinutes: 10,
    lockChannels: false,
    minAccountAgeDays: 0,
    youngAccountAction: 'kick', // kick | timeout | ban
    noAvatarAction: 'none', // none | kick | timeout
  },
  antinuke: {
    alertChannel: null,
    whitelist: [],
    limit: 3,
    seconds: 10,
    punishment: 'strip', // strip (tira os cargos) | kick | ban
    watchChannelDelete: true,
    watchRoleDelete: true,
    watchBans: true,
    watchKicks: true,
    watchChannelCreate: false,
    watchWebhooks: true,
    blockBots: true,
  },
  levels: {
    xpMin: 15,
    xpMax: 25,
    cooldownSeconds: 60,
    voiceXpPerMinute: 5,
    ignoredChannels: [],
    ignoredRoles: [],
    multipliers: [], // [{ roleId, multiplier }]
    rewards: [], // [{ level, roleId }]
    stackRewards: true,
    announce: 'same', // same | channel | dm | off
    announceChannel: null,
    levelUpMessage: '🎉 Parabéns {user}, você subiu para o **nível {level}**!',
    publicLeaderboard: false,
  },
  tempVoice: {
    hubChannels: [],
    category: null,
    nameTemplate: '🔊 Sala de {user}',
    userLimit: 0,
    ownerManage: true,
  },
  counters: {
    items: [],
  },
  invites: {
    fakeAccountDays: 7,
  },
  giveaways: {
    managerRoles: [],
    color: '#22c55e',
    emoji: '🎉',
    dmWinners: true,
    pingRole: null,
  },
  verification: {
    channel: null,
    panelMessageId: null,
    panel: defaultEmbed('Verificação', 'Para ter acesso ao servidor, clique em **Verificar** e digite o código da imagem.'),
    buttonLabel: 'Verificar',
    buttonEmoji: '✅',
    captcha: true,
    verifiedRoles: [],
    removeRoles: [],
    kickAfterMinutes: 0,
  },
};

module.exports = {
  DASHBOARD_MODULES,
  FEATURE_MODULES,
  LOG_TYPES,
  LANGUAGES,
  COLORS,
  MAX,
  DEFAULT_SETTINGS,
  EMPTY_MESSAGE,
  defaultEmbed,
};
