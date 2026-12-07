'use strict';

const rateLimit = require('express-rate-limit');
const { securityEvent } = require('../../services/securityLog');

const handler = (req, res, _next, options) => {
  securityEvent('rate_limited', req, { path: req.originalUrl });
  res.status(options.statusCode).json({ error: 'Muitas requisições. Aguarde um pouco e tente novamente.' });
};

const base = { standardHeaders: 'draft-7', legacyHeaders: false, handler };

const apiLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 300 });
const authLimiter = rateLimit({ ...base, windowMs: 5 * 60_000, limit: 30 });
// Actions that hit Discord (sending messages, moderation...). Keyed by user.
const actionLimiter = rateLimit({
  ...base,
  windowMs: 60_000,
  limit: 30,
  keyGenerator: (req) => req.session?.user?.id || rateLimit.ipKeyGenerator(req.ip),
});

module.exports = { apiLimiter, authLimiter, actionLimiter };
