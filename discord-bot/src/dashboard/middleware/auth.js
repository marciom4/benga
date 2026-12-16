'use strict';

const config = require('../../config');
const { securityEvent } = require('../../services/securityLog');
const ownerService = require('../../services/ownerService');

/** Identificador de quem está logado: o ID do Discord ou "client:<id>" para clientes. */
const viewerId = (req) => req.session?.user?.id || (req.session?.admin ? 'admin' : null) || (req.session?.client ? `client:${req.session.client.id}` : null);

function requireAuth(req, res, next) {
  if (req.session?.user) {
    // Só o dono entra com o Discord. Sessões antigas (de antes dessa regra) saem.
    if (!req.session.user.ownerOk) {
      securityEvent('non_owner_session_blocked', req, { userId: req.session.user.id });
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Só o dono do bot pode entrar com o Discord.' });
    }
    req.actor = { id: req.session.user.id, tag: req.session.user.username, ip: req.ip };
    return next();
  }
  if (req.session?.admin) {
    req.actor = { id: 'admin', tag: `dono ${req.session.admin.username}`, ip: req.ip };
    return next();
  }
  if (req.session?.client) {
    req.actor = { id: `client:${req.session.client.id}`, tag: `cliente ${req.session.client.username}`, ip: req.ip };
    return next();
  }
  return res.status(401).json({ error: 'Não autenticado. Faça login com o Discord.' });
}

/** OWNER_IDS, or the application owner as reported by the bot (locally or through the bridge). */
async function isOwnerRequest(req) {
  if (req.session?.admin) return true; // login do dono com usuário e senha
  return isOwnerId(req, req.session?.user?.id);
}

/** Confere se um ID do Discord é do dono: OWNER_IDS ou o dono da aplicação no Developer Portal. */
async function isOwnerId(req, id) {
  if (!id) return false;
  if (config.discord.ownerIds.includes(id)) return true;
  const client = req.app.get('client');
  if (client) return ownerService.isOwner(client, id);
  const bridge = req.app.get('bridge');
  return bridge ? bridge.isOwner(id) : false;
}

async function requireOwner(req, res, next) {
  try {
    if (await isOwnerRequest(req)) return next();
  } catch { /* treated as not owner */ }
  securityEvent('forbidden_owner_route', req, { path: req.originalUrl });
  return res.status(403).json({ error: 'Acesso restrito aos donos do bot.' });
}

/** Só para clientes logados com usuário e senha. */
function requireClient(req, res, next) {
  if (req.session?.client) return next();
  return res.status(403).json({ error: 'Área só para clientes.' });
}

module.exports = { isOwnerId, requireAuth, requireOwner, requireClient, isOwnerRequest, viewerId };
