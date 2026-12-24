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
  keyGenerator: (req) => req.session?.user?.id || (req.session?.admin ? 'admin' : null) || (req.session?.client ? `client:${req.session.client.id}` : rateLimit.ipKeyGenerator(req.ip)),
});

// Login da área de clientes: poucas tentativas por IP (além do bloqueio por conta).
// Script da cidade: ~6 pedidos por minuto normalmente; folga para várias cidades no mesmo IP.
const fivemLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 240 });
const clientLoginLimiter = rateLimit({ ...base, windowMs: 15 * 60_000, limit: 15 });
// Chat do site: o visitante busca respostas a cada poucos segundos enquanto a janela está aberta.
const chatLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 90 });

module.exports = { apiLimiter, authLimiter, actionLimiter, clientLoginLimiter, fivemLimiter, chatLimiter };
