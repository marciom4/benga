'use strict';

const config = require('../../config');
const { securityEvent } = require('../../services/securityLog');

function requireAuth(req, res, next) {
  if (req.session?.user) {
    req.actor = { id: req.session.user.id, tag: req.session.user.username, ip: req.ip };
    return next();
  }
  return res.status(401).json({ error: 'Não autenticado. Faça login com o Discord.' });
}

function requireOwner(req, res, next) {
  if (req.session?.user && config.discord.ownerIds.includes(req.session.user.id)) return next();
  securityEvent('forbidden_owner_route', req, { path: req.originalUrl });
  return res.status(403).json({ error: 'Acesso restrito aos donos do bot.' });
}

module.exports = { requireAuth, requireOwner };
