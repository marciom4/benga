'use strict';

const express = require('express');
const auth = require('../controllers/authController');
const { botInviteUrl } = require('../services/discordOAuth');
const { authLimiter } = require('../dashboard/middleware/rateLimits');
const { asyncHandler } = require('../utils/httpError');

const router = express.Router();

router.get('/login', authLimiter, auth.login);
router.get('/callback', authLimiter, asyncHandler(auth.callback));
// Public shortcut to add the bot to a server (used by the landing page).
router.get('/invite', (req, res) => res.redirect(botInviteUrl()));

module.exports = router;
