'use strict';

const config = require('../../config');
const { randomToken, safeEqual } = require('../../services/crypto');
const { securityEvent } = require('../../services/securityLog');

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

function ensureCsrfToken(req) {
  if (!req.session.csrfToken) req.session.csrfToken = randomToken(32);
  return req.session.csrfToken;
}

/**
 * CSRF protection (synchronizer token): every state-changing request must send the
 * session token in the X-CSRF-Token header, and its Origin (when present) must match BASE_URL.
 */
function csrfProtection(req, res, next) {
  if (SAFE.has(req.method)) return next();
  const origin = req.get('origin');
  if (origin && origin !== new URL(config.web.baseUrl).origin) {
    securityEvent('csrf_origin_mismatch', req, { origin });
    return res.status(403).json({ error: 'Origem da requisição não permitida.' });
  }
  const token = req.get('x-csrf-token');
  if (!req.session?.csrfToken || !safeEqual(token, req.session.csrfToken)) {
    securityEvent('csrf_invalid', req, { path: req.originalUrl });
    return res.status(403).json({ error: 'Token CSRF inválido. Recarregue a página.' });
  }
  return next();
}

module.exports = { ensureCsrfToken, csrfProtection };
