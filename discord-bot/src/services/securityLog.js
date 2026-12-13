'use strict';

const { security } = require('../database/repositories/logs');
const logger = require('../utils/logger')('security');

/** Records a security relevant event (login, denied access, CSRF failure, rate limit...). */
function securityEvent(type, req, details = null) {
  try {
    security.insert({
      type,
      user_id: req?.session?.user?.id || (req?.session?.admin ? 'admin' : null) || (req?.session?.client ? `client:${req.session.client.id}` : null),
      ip: req?.ip || null,
      user_agent: req?.get?.('user-agent')?.slice(0, 300) || null,
      details,
    });
    if (!['login', 'logout'].includes(type)) logger.warn(`${type}`, { ip: req?.ip, user: req?.session?.user?.id, details });
  } catch (err) {
    logger.error('Falha ao registrar evento de segurança', err);
  }
}

module.exports = { securityEvent };
