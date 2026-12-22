'use strict';

const settings = require('../services/settingsService');
const { isStaff, alert, punish, ACTION_LABEL } = require('./protection');
const stats = require('../services/statsService');

/**
 * Automod sem IA: filtros instantâneos e gratuitos para spam, mensagens repetidas, convites,
 * links, palavras proibidas, excesso de maiúsculas, menções e emojis.
 */

const RULE_LABEL = {
  spam: 'Spam (muitas mensagens seguidas)',
  duplicates: 'Mensagens repetidas',
  invites: 'Convite de outro servidor',
  links: 'Link não permitido',
  words: 'Palavra proibida',
  caps: 'Excesso de letras maiúsculas',
  mentions: 'Menções em massa',
  emojis: 'Excesso de emojis',
  scam: 'Golpe ou link falso (Nitro, Steam, presente)',
  newlines: 'Mensagem com linhas demais',
};

// Domínios oficiais que parecem com os dos golpes.
const OFFICIAL = ['discord.com', 'discord.gg', 'discord.gift', 'discordapp.com', 'discordapp.net', 'discord.media', 'discordstatus.com',
  'steampowered.com', 'steamcommunity.com', 'steamstatic.com', 'epicgames.com', 'roblox.com', 'twitch.tv', 'youtube.com', 'youtu.be', 'google.com'];
// Partes de domínio que imitam marcas (d1scord, disc0rd, steamcommunlty, nitro-gift...).
const LOOKALIKE = /(d[il1|][s5]c[o0]r[dcl]|d[il1]scrod|dlscord|discorcl|st[e3]am|stearn|nitr[o0]|gift|airdrop|free-?skin|robux)/i;
const BAIT = /(nitro|steam|gift|presente|gr[aá]tis|free|airdrop|robux|skins?|cs2|giveaway|sorteio)/i;

/** Golpes comuns no Discord. Devolve o motivo ou null. Função pura (testável). */
function scamReason(text) {
  const hosts = [...String(text).matchAll(LINK_RE)].map((m) => m[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, ''));
  for (const h of hosts) {
    if (hostAllowed(h, OFFICIAL)) continue;
    if (LOOKALIKE.test(h)) return `link imitando site oficial: ${h}`;
  }
  if (hosts.length && /@everyone|@here/.test(text) && BAIT.test(text)) return 'link com @everyone oferecendo prêmio';
  if (hosts.length && /(free|gr[aá]tis)\s*(discord\s*)?nitro/i.test(text)) return 'oferta de Nitro grátis com link';
  return null;
}

const recent = new Map(); // `${guildId}:${userId}` → [{ at, content }]
const INVITE_RE = /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg|invite\.gg)\/([a-z0-9-]+)/i;
const LINK_RE = /\bhttps?:\/\/([^\s/<>]+)/gi;
const EMOJI_RE = /<a?:\w+:\d+>|\p{Extended_Pictographic}/gu;

/** Remove acentos e troca números/símbolos usados para driblar o filtro (0→o, 1→i, 3→e, 4→a, @→a, $→s). */
function normalize(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[0@4]/g, (c) => ({ 0: 'o', '@': 'a', 4: 'a' }[c])).replace(/1|!/g, 'i').replace(/3/g, 'e').replace(/\$|5/g, 's').replace(/7/g, 't');
}

function hostAllowed(host, allowed) {
  host = host.toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '');
  return allowed.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Confere uma mensagem contra os filtros. Devolve { rule, detail } ou null. Função pura (testável). */
function check(cfg, content, history = [], { mentionCount = 0, ownInviteCodes = [] } = {}) {
  if (cfg.spam.enabled && history.length >= cfg.spam.messages) {
    const since = Date.now() - cfg.spam.seconds * 1000;
    if (history.filter((h) => h.at >= since).length >= cfg.spam.messages) return { rule: 'spam', detail: `${cfg.spam.messages}+ mensagens em ${cfg.spam.seconds}s` };
  }
  const text = String(content || '');
  if (cfg.duplicates.enabled && text.length >= 3) {
    const same = history.slice(-cfg.duplicates.count).filter((h) => h.content === text.toLowerCase().trim()).length;
    if (same >= cfg.duplicates.count) return { rule: 'duplicates', detail: `mesma mensagem ${same}x` };
  }
  if (cfg.invites.enabled) {
    const m = text.match(INVITE_RE);
    if (m && !ownInviteCodes.includes(m[1])) return { rule: 'invites', detail: m[0] };
  }
  if (cfg.links.enabled) {
    for (const m of text.matchAll(LINK_RE)) {
      if (INVITE_RE.test(m[0]) && !cfg.invites.enabled) continue;
      if (!hostAllowed(m[1], cfg.links.allowed)) return { rule: 'links', detail: m[1] };
    }
  }
  if (cfg.words.enabled && cfg.words.list.length) {
    const norm = normalize(text);
    const squashed = norm.replace(/[^a-z0-9]/g, '');
    for (const word of cfg.words.list) {
      const w = normalize(word).trim();
      if (!w) continue;
      // Palavra inteira no texto normal, ou escondida com pontos/espaços ("p.a.l.a.v.r.a") se tiver 4+ letras.
      const re = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`);
      if (re.test(norm) || (w.length >= 4 && squashed.includes(w.replace(/[^a-z0-9]/g, '')))) return { rule: 'words', detail: word };
    }
  }
  if (cfg.caps.enabled) {
    const letters = text.replace(/<[^>]+>|https?:\/\/\S+/g, '').replace(/[^a-zA-ZÀ-ÿ]/g, '');
    if (letters.length >= cfg.caps.minLength) {
      const upper = letters.replace(/[^A-ZÀ-Þ]/g, '').length;
      if ((upper / letters.length) * 100 >= cfg.caps.percent) return { rule: 'caps', detail: `${Math.round((upper / letters.length) * 100)}% maiúsculas` };
    }
  }
  if (cfg.scam?.enabled) {
    const why = scamReason(text);
    if (why) return { rule: 'scam', detail: why };
  }
  if (cfg.newlines?.enabled) {
    const lines = text.split('\n').length;
    if (lines > cfg.newlines.max) return { rule: 'newlines', detail: `${lines} linhas` };
  }
  if (cfg.mentions.enabled && mentionCount > cfg.mentions.max) return { rule: 'mentions', detail: `${mentionCount} menções` };
  if (cfg.emojis.enabled) {
    const count = (text.match(EMOJI_RE) || []).length;
    if (count > cfg.emojis.max) return { rule: 'emojis', detail: `${count} emojis` };
  }
  return null;
}

function remember(key, content) {
  const list = recent.get(key) || [];
  list.push({ at: Date.now(), content: String(content || '').toLowerCase().trim() });
  if (list.length > 30) list.splice(0, list.length - 30);
  recent.set(key, list);
  return list;
}

const ownInvites = new Map(); // guildId → { codes, at }
async function ownInviteCodes(guild) {
  const cached = ownInvites.get(guild.id);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.codes;
  const codes = [];
  if (guild.vanityURLCode) codes.push(guild.vanityURLCode);
  const invites = await guild.invites.fetch().catch(() => null);
  if (invites) codes.push(...invites.keys());
  ownInvites.set(guild.id, { codes, at: Date.now() });
  return codes;
}

/** Chamado em toda mensagem. Devolve true se a mensagem foi barrada. */
async function onMessage(message) {
  const { guild, member } = message;
  if (!guild || message.author.bot || !member || !settings.isEnabled(guild.id, 'automod')) return false;
  const cfg = settings.get(guild.id, 'automod');
  if (cfg.ignoredChannels.includes(message.channelId) || cfg.ignoredChannels.includes(message.channel.parentId)) return false;
  if (isStaff(member) || cfg.ignoredRoles.some((r) => member.roles.cache.has(r))) return false;

  const key = `${guild.id}:${member.id}`;
  const history = remember(key, message.content);
  const mentionCount = message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 1 : 0);
  const invites = cfg.invites.enabled && INVITE_RE.test(message.content) ? await ownInviteCodes(guild) : [];
  const hit = check(cfg, message.content, history, { mentionCount, ownInviteCodes: invites });
  if (!hit) return false;

  const rule = cfg[hit.rule];
  if (hit.rule === 'spam' || hit.rule === 'duplicates') recent.delete(key); // não pune de novo a cada mensagem seguinte
  stats.increment(guild.id, 'automod');
  await message.delete().catch(() => null);
  if (hit.rule === 'spam') {
    // Apaga também as mensagens recentes do spammer no canal.
    const msgs = message.channel.messages.cache.filter((m) => m.author.id === member.id && Date.now() - m.createdTimestamp < cfg.spam.seconds * 2000);
    if (msgs.size) await message.channel.bulkDelete(msgs, true).catch(() => null);
  }
  const reason = `Automod: ${RULE_LABEL[hit.rule]}`;
  if (rule.action !== 'delete') await punish(guild, member.id, rule.action, reason, { timeoutMs: cfg.timeoutMinutes * 60_000 });
  if (cfg.notifyUser) {
    const note = await message.channel.send({ content: `<@${member.id}>, sua mensagem foi removida: **${RULE_LABEL[hit.rule].toLowerCase()}**.`, allowedMentions: { users: [member.id] } }).catch(() => null);
    if (note) setTimeout(() => note.delete().catch(() => null), 6000).unref?.();
  }
  await alert(guild, {
    title: `Automod: ${RULE_LABEL[hit.rule]}`,
    description: `<@${member.id}> em <#${message.channelId}>`,
    color: 0xf97316,
    targetId: member.id,
    fields: [
      { name: 'Ação', value: ACTION_LABEL[rule.action], inline: true },
      { name: 'Detalhe', value: String(hit.detail).slice(0, 200), inline: true },
      { name: 'Mensagem', value: message.content ? `\`\`\`${message.content.slice(0, 900).replace(/```/g, '´´´')}\`\`\`` : '—' },
    ],
    data: { rule: hit.rule, action: rule.action, userId: member.id },
  });
  return true;
}

// Limpa o histórico de quem parou de falar.
setInterval(() => {
  const old = Date.now() - 5 * 60_000;
  for (const [k, list] of recent) if (!list.length || list[list.length - 1].at < old) recent.delete(k);
}, 60_000).unref();

module.exports = { onMessage, check, normalize, scamReason, RULE_LABEL };
