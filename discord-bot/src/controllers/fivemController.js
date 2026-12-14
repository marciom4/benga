'use strict';

const config = require('../config');
const fivem = require('../systems/fivem');
const script = require('../systems/fivemScript');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { servers, links } = require('../database/repositories/whitelist');
const { HttpError, pagination, paged, str } = require('../utils/httpError');
const logger = require('../utils/logger')('fivem-api');

/** Endereço público que o script da cidade chama (o painel repassa para o bot). */
const apiUrl = (guildId) => `${config.bridge.panelUrl || config.web.baseUrl}/api/fivem/${guildId}`;

async function overview(req, res) {
  const g = req.guild;
  const cfg = settings.get(g.id, 'fivem');
  const row = servers.find(g.id);
  const live = await fivem.liveStatus(g.id, cfg);
  res.json({
    connected: !!row,
    script: row ? { lastSeen: row.last_seen, players: row.players, maxPlayers: row.max_players, hostname: row.hostname, version: row.resource_version, online: !!row.last_seen && Date.now() - row.last_seen < fivem.ONLINE_MS } : null,
    live,
    nextRestart: fivem.nextRestart(g.id, cfg),
    apiUrl: apiUrl(g.id),
    linked: links.list(g.id, { limit: 1 }).total,
    onlineLinked: links.list(g.id, { online: true, limit: 1 }).total,
    frameworks: Object.fromEntries(Object.entries(script.FRAMEWORKS).map(([k, v]) => [k, v.label])),
    cfx: fivem.cfxCode(cfg.connect),
  });
}

function token(req, res) {
  const row = servers.find(req.guild.id);
  if (!row) throw new HttpError(404, 'Gere a chave primeiro.');
  res.json({ token: row.token });
}

function regenerate(req, res) {
  const row = servers.regenerate(req.guild.id);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'fivem.token', module: 'fivem' });
  res.json({ token: row.token });
}

function download(req, res) {
  const row = servers.find(req.guild.id) || servers.regenerate(req.guild.id);
  const framework = script.FRAMEWORKS[req.query.framework] ? req.query.framework : 'creative';
  const cfg = settings.get(req.guild.id, 'fivem');
  const buf = script.buildResource({ apiUrl: apiUrl(req.guild.id), token: row.token, framework, checkOnConnect: cfg.requireWhitelist });
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'fivem.download', module: 'fivem', key: framework });
  res.json({ filename: 'drn_bridge.zip', base64: buf.toString('base64') });
}

function listLinks(req, res) {
  const p = pagination(req.query);
  const data = links.list(req.guild.id, { search: str(req.query.search), online: req.query.online === '1', ...p });
  data.rows = data.rows.map((r) => {
    const m = req.guild.members.cache.get(r.discord_id);
    return { ...r, online: !!r.online, member: m ? { name: m.displayName, nickname: m.nickname, avatar: m.user.displayAvatarURL({ size: 64 }) } : null };
  });
  res.json(paged(data, p));
}

function removeLink(req, res) {
  if (!links.remove(req.guild.id, String(req.params.discordId))) throw new HttpError(404, 'Vínculo não encontrado.');
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'fivem.unlink', module: 'fivem', key: `<@${req.params.discordId}>` });
  res.json({ ok: true });
}

async function publishStatus(req, res) {
  if (!settings.isEnabled(req.guild.id, 'fivem')) throw new HttpError(400, 'Ligue o módulo "Integração FiveM" primeiro.');
  const r = await fivem.updateStatusEmbed(req.guild, { force: true });
  if (r.state === 'no_channel') throw new HttpError(400, 'Escolha o canal do status primeiro.');
  if (r.state === 'error') throw new HttpError(400, r.problem);
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'fivem.status', module: 'fivem' });
  res.json(r);
}

/** Rota pública chamada pelo script da cidade (a chave vai no corpo do pedido). */
async function publicApi(req, res) {
  try {
    res.json(await fivem.handleApi(req.params.guildId, req.params.action, req.body || {}));
  } catch (err) {
    if (!err.status) logger.error('Erro na API do FiveM', err);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Erro interno.' });
  }
}

module.exports = { overview, token, regenerate, download, listLinks, removeLink, publishStatus, publicApi };
