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
