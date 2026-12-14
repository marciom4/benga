'use strict';

const config = require('../config');
const { feeds: repo } = require('../database/repositories/community');
const settings = require('../services/settingsService');
const logger = require('../utils/logger')('notificacoes');

/**
 * Notificações: vídeo novo no YouTube (pelo feed RSS público, sem chave) e live na Twitch (API Helix).
 */
const UA = 'Mozilla/5.0 (compatible; DiscordBot)';
const DEFAULTS = {
  youtube: '📺 **{name}** postou um vídeo novo: **{title}**\n{url}',
  twitch: '🔴 **{name}** está ao vivo na Twitch: **{title}** ({game})\n{url}',
};

async function getText(url, { timeout = 15_000, headers = {} } = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'pt-BR,pt;q=0.9', ...headers }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Aceita link do canal, @usuário ou o ID (UC...). Devolve o ID do canal. */
async function resolveYouTube(target) {
  const t = target.trim();
  const direct = t.match(/(UC[\w-]{22})/);
  if (direct) return direct[1];
  let url;
  if (/^https?:\/\//i.test(t)) url = t;
  else if (t.startsWith('@')) url = `https://www.youtube.com/${t}`;
  else url = `https://www.youtube.com/@${t}`;
  if (!/^https:\/\/(www\.|m\.)?youtube\.com\//i.test(url)) throw new Error('Use um link do youtube.com, o @ do canal ou o ID que começa com UC.');
  const html = await getText(url);
  const id = html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] || html.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/)?.[1] || html.match(/"channelId":"(UC[\w-]{22})"/)?.[1];
  if (!id) throw new Error('Não encontrei esse canal do YouTube.');
  return id;
}

function parseYouTubeFeed(xml) {
  const name = decode(xml.match(/<author>\s*<name>([^<]*)<\/name>/)?.[1] || xml.match(/<title>([^<]*)<\/title>/)?.[1] || '');
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => ({
    id: m[1].match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1],
    title: decode(m[1].match(/<title>([^<]*)<\/title>/)?.[1] || ''),
    url: m[1].match(/<link rel="alternate" href="([^"]+)"/)?.[1],
    published: Date.parse(m[1].match(/<published>([^<]+)<\/published>/)?.[1] || '') || 0,
  })).filter((e) => e.id);
  return { name, entries };
}

async function fetchYouTube(channelId) {
  return parseYouTubeFeed(await getText(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`));
}

// ---- Twitch
let twitchToken = null; // { value, expires }
const twitchEnabled = () => !!(config.twitch.clientId && config.twitch.clientSecret);

async function twitchAuth() {
  if (twitchToken && twitchToken.expires > Date.now() + 60_000) return twitchToken.value;
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.twitch.clientId, client_secret: config.twitch.clientSecret, grant_type: 'client_credentials' }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Twitch recusou a chave (HTTP ${res.status}). Confira TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET.`);
  const j = await res.json();
  twitchToken = { value: j.access_token, expires: Date.now() + j.expires_in * 1000 };
  return twitchToken.value;
}

async function helix(path) {
  const token = await twitchAuth();
  const res = await fetch(`https://api.twitch.tv/helix/${path}`, { headers: { 'client-id': config.twitch.clientId, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 401) { twitchToken = null; throw new Error('Token da Twitch expirou, tento de novo no próximo ciclo.'); }
  if (!res.ok) throw new Error(`Twitch HTTP ${res.status}`);
  return (await res.json()).data || [];
}

function twitchLogin(target) {
  const t = target.trim().replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '').replace(/^@/, '').split(/[/?#]/)[0].toLowerCase();
  if (!/^[a-z0-9_]{3,25}$/.test(t)) throw new Error('Use o nome do canal da Twitch (ex.: gaules) ou o link twitch.tv/nome.');
  return t;
}

/** Valida e normaliza um feed novo (chamado pelo painel). */
async function prepare(data) {
  if (data.platform === 'youtube') {
    const id = await resolveYouTube(data.target);
    const feed = await fetchYouTube(id);
    return { ...data, target: id, name: feed.name || id, last_item: feed.entries[0]?.id || null };
  }
  if (!twitchEnabled()) throw new Error('A Twitch precisa das chaves TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET no .env do bot.');
  const login = twitchLogin(data.target);
  const [user] = await helix(`users?login=${login}`);
  if (!user) throw new Error('Esse canal da Twitch não existe.');
  return { ...data, target: user.login, name: user.display_name };
}

function render(feed, vars) {
  const text = (feed.message || DEFAULTS[feed.platform]).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  const ping = feed.mention_role ? `<@&${feed.mention_role}> ` : '';
  return { content: (ping + text).slice(0, 2000), allowedMentions: { roles: feed.mention_role ? [feed.mention_role] : [], parse: /@everyone|@here/.test(feed.message) ? ['everyone'] : [] } };
}

async function post(guild, feed, vars) {
  const channel = guild.channels.cache.get(feed.channel_id);
  if (!channel?.isTextBased()) throw new Error('O canal do aviso não existe mais.');
  await channel.send(render(feed, vars));
}

async function checkYouTube(guild, feed) {
  const { name, entries } = await fetchYouTube(feed.target);
  if (!entries.length) return repo.checked(feed.id, { name });
  const latest = entries[0];
  if (!feed.last_item) return repo.checked(feed.id, { last_item: latest.id, name });
  if (latest.id === feed.last_item) return repo.checked(feed.id, { name });
  const idx = entries.findIndex((e) => e.id === feed.last_item);
  // Vídeos novos desde o último aviso (no máximo 3, do mais antigo para o mais novo).
  const fresh = (idx === -1 ? [latest] : entries.slice(0, idx)).slice(0, 3).reverse()
    .filter((e) => !e.published || Date.now() - e.published < 7 * 86_400_000);
  for (const e of fresh) await post(guild, feed, { name: name || feed.name, title: e.title, url: e.url || `https://youtu.be/${e.id}` });
  repo.checked(feed.id, { last_item: latest.id, name });
}

async function checkTwitch(feedsByGuild) {
  const list = feedsByGuild.filter(([, f]) => f.platform === 'twitch');
  if (!list.length || !twitchEnabled()) return;
  const logins = [...new Set(list.map(([, f]) => f.target))];
  const live = new Map();
  for (let i = 0; i < logins.length; i += 100) {
    const data = await helix(`streams?${logins.slice(i, i + 100).map((l) => `user_login=${encodeURIComponent(l)}`).join('&')}`);
    for (const s of data) live.set(s.user_login.toLowerCase(), s);
  }
  for (const [guild, f] of list) {
    const s = live.get(f.target);
    try {
      if (s && !f.live) {
        await post(guild, f, { name: s.user_name, title: s.title, game: s.game_name || 'sem categoria', url: `https://twitch.tv/${s.user_login}`, viewers: s.viewer_count });
        repo.checked(f.id, { live: true, last_item: s.id, name: s.user_name });
      } else if (!s && f.live) repo.checked(f.id, { live: false });
      else repo.checked(f.id, {});
    } catch (err) { repo.checked(f.id, { error: err.message.slice(0, 300) }); }
  }
}

async function tick(findGuild, platform) {
  const pairs = repo.all().filter((f) => f.platform === platform).map((f) => [findGuild(f.guild_id), f]).filter(([g, f]) => g && settings.isEnabled(f.guild_id, 'notifications'));
  if (platform === 'twitch') return checkTwitch(pairs).catch((err) => logger.warn(`Twitch: ${err.message}`));
  for (const [guild, f] of pairs) {
    await checkYouTube(guild, f).catch((err) => { repo.checked(f.id, { error: err.message.slice(0, 300) }); logger.warn(`YouTube ${f.target}: ${err.message}`); });
  }
  return null;
}

module.exports = { prepare, tick, render, post, parseYouTubeFeed, twitchLogin, twitchEnabled, DEFAULTS, _checkYouTube: checkYouTube, _checkTwitch: checkTwitch };
