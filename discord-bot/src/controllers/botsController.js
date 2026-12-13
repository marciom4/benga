'use strict';

const manager = require('../bot/manager');
const { securityEvent } = require('../services/securityLog');
const { HttpError } = require('../utils/httpError');

const wrap = (fn) => async (req, res) => {
  try {
    return await fn(req, res);
  } catch (err) {
    if (err instanceof manager.BotError) throw new HttpError(err.status, err.message);
    throw err;
  }
};
const idOf = (req) => {
  const id = Number(req.params.botId);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Bot inválido.');
  return id;
};
const pub = (row) => row && ({ id: row.id, name: row.name, enabled: row.enabled, last_error: row.last_error });

const list = wrap((req, res) => res.json(manager.list()));

const add = wrap(async (req, res) => {
  const row = await manager.add(req.body?.token, req.actor || { id: req.session.user?.id });
  securityEvent('bot_added', req, { botId: row.id, name: row.name });
  res.status(201).json(pub(row));
});

const updateToken = wrap(async (req, res) => {
  const row = await manager.replaceToken(idOf(req), req.body?.token);
  securityEvent('bot_token_changed', req, { botId: row.id, name: row.name });
  res.json(pub(row));
});

const toggle = wrap(async (req, res) => {
  const row = await manager.setEnabled(idOf(req), !!req.body?.enabled);
  res.json(pub(row));
});

const restart = wrap(async (req, res) => res.json(pub(await manager.restart(idOf(req)))));

const remove = wrap(async (req, res) => {
  const id = idOf(req);
  const row = manager.list().bots.find((b) => b.id === id);
  if (!row) throw new HttpError(404, 'Bot não encontrado.');
  if (String(req.body?.confirm || '').trim() !== row.name.trim()) throw new HttpError(400, 'Digite o nome exato do bot para confirmar.');
  await manager.remove(id);
  securityEvent('bot_removed', req, { botId: id, name: row.name });
  res.json({ ok: true });
});

module.exports = { list, add, updateToken, toggle, restart, remove };
