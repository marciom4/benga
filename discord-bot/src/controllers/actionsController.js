'use strict';

const repo = require('../database/repositories/actions');
const actions = require('../systems/actions');
const settings = require('../services/settingsService');
const audit = require('../services/auditService');
const { HttpError, pagination, paged, str } = require('../utils/httpError');

const DAY = 86_400_000;
const sinceOf = (range) => ({ '7d': Date.now() - 7 * DAY, '30d': Date.now() - 30 * DAY }[range] || 0);

function status(req, res) {
  const cfg = settings.get(req.guild.id, 'actions');
  const channel = cfg.panelChannel ? req.guild.channels.cache.get(cfg.panelChannel) : null;
  const since = sinceOf(req.query.range);
  res.json({
    problems: actions.problems(req.guild, cfg),
    published: !!(cfg.panelMessageId && channel),
    panelUrl: cfg.panelMessageId && channel ? `https://discord.com/channels/${req.guild.id}/${channel.id}/${cfg.panelMessageId}` : null,
    summary: repo.summary(req.guild.id, since),
    ranking: repo.ranking(req.guild.id, since),
  });
}

function list(req, res) {
  const p = pagination(req.query);
  const st = ['open', 'won', 'lost', 'cancelled'].includes(req.query.status) ? req.query.status : undefined;
  const size = actions.SIZES.includes(req.query.size) ? req.query.size : undefined;
  res.json(paged(repo.list(req.guild.id, { status: st, size, search: str(req.query.search), since: sinceOf(req.query.range), ...p }), p));
}

function get(req, res) {
  const a = repo.find(Number(req.params.actionId));
  if (!a || a.guild_id !== req.guild.id) throw new HttpError(404, 'Ação não encontrada.');
  res.json(a);
}

async function finish(req, res) {
  const st = req.body?.status;
  if (!['won', 'lost', 'cancelled'].includes(st)) throw new HttpError(400, 'Resultado inválido.');
  let done;
  try {
    done = await actions.finish(req.guild, Number(req.params.actionId), st, { id: req.actor.id, tag: `${req.actor.tag} (painel)` });
  } catch (err) {
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: `actions.${st}`, module: 'actions', key: `#${done.id}` });
  res.json(done);
}

async function publish(req, res) {
  let msg;
  try {
    msg = await actions.publishPanel(req.guild);
  } catch (err) {
    if (err.name === 'DiscordAPIError') throw err;
    throw new HttpError(400, err.message);
  }
  audit.record({ guildId: req.guild.id, actor: req.actor, action: 'actions.publish', module: 'actions' });
  res.json({ ok: true, url: msg.url });
}

module.exports = { status, list, get, finish, publish };
