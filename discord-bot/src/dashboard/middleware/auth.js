'use strict';

const config = require('../../config');
const { securityEvent } = require('../../services/securityLog');
const ownerService = require('../../services/ownerService');

function requireAuth(req, res, next) {
  if (req.session?.user) {
    req.actor = { id: req.session.user.id, tag: req.session.user.username, ip: req.ip };
    return next();
  }
  return res.status(401).json({ error: 'Não autenticado. Faça login com o Discord.' });
}

/** OWNER_IDS, or the application owner as reported by the bot (locally or through the bridge). */
async function isOwnerRequest(req) {
  const id = req.session?.user?.id;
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

module.exports = { requireAuth, requireOwner, isOwnerRequest };
