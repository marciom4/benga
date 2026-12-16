'use strict';

const express = require('express');
const auth = require('../controllers/authController');
const { botInviteUrl } = require('../services/discordOAuth');
const { authLimiter } = require('../dashboard/middleware/rateLimits');
const { asyncHandler } = require('../utils/httpError');

const router = express.Router();

router.get('/login', authLimiter, auth.login);
router.get('/callback', authLimiter, asyncHandler(auth.callback));
// Link para adicionar o bot: só para o dono logado (o site público não mostra mais).
router.get('/invite', (req, res) => {
  if (req.session?.admin || req.session?.user?.ownerOk) return res.redirect(botInviteUrl());
  return res.redirect('/');
});

module.exports = router;
