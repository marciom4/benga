'use strict';

const http = require('node:http');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const config = require('../config');
const SQLiteStore = require('./sessionStore');
const { setupSocket } = require('./socket');
const { errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('../routes/auth');
const { createApiRouter } = require('../routes/api');
const logger = require('../utils/logger')('web');

const PUBLIC_DIR = path.join(__dirname, 'public');

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function privacyContact() {
  const c = config.privacy.contact;
  if (!c) return 'pelo servidor de suporte do bot no Discord ou falando diretamente com o dono do bot';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return `<a href="mailto:${escapeHtml(c)}">${escapeHtml(c)}</a>`;
  if (/^https:\/\/\S+$/i.test(c)) return `<a href="${escapeHtml(c)}" rel="noopener">${escapeHtml(c)}</a>`;
  return escapeHtml(c);
}

let privacyTemplate = null;
function renderPrivacy() {
  privacyTemplate ??= require('node:fs').readFileSync(path.join(PUBLIC_DIR, 'privacy.html'), 'utf8');
  const days = config.storage.logRetentionDays;
  const values = {
    BRAND: escapeHtml(config.brandName),
    UPDATED: escapeHtml(config.privacy.updated),
    CONTACT: privacyContact(),
    SESSION_DAYS: String(Math.max(1, Math.round(config.web.sessionTtlMs / 86_400_000))),
    LOG_RETENTION: days > 0 ? `${days} dias` : 'sem prazo automático; a equipe do servidor pode pedir a exclusão',
  };
  return privacyTemplate.replace(/\{\{(\w+)\}\}/g, (m, k) => values[k] ?? m);
}

function createServer(client, { bridge = null } = {}) {
  const app = express();
  app.set('client', client);
  app.set('bridge', bridge);
  app.set('trust proxy', config.web.trustProxy ? 1 : false);
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'font-src': ["'self'", 'data:'],
        'img-src': ["'self'", 'data:', 'https:'],
        'connect-src': ["'self'", 'ws:', 'wss:'],
        'frame-src': ["'self'"],
        'frame-ancestors': ["'self'"],
        'form-action': ["'self'", 'https://discord.com'],
        'upgrade-insecure-requests': config.web.secureCookies ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
  }));
  // O chat de atendimento roda dentro de sites de outras pessoas.
  app.use(['/chat.js', '/api/chat'], (req, res, next) => { res.set('Cross-Origin-Resource-Policy', 'cross-origin'); next(); });

  const sessionMiddleware = session({
    name: 'sid',
    secret: config.web.sessionSecret,
    store: new SQLiteStore({ ttlMs: config.web.sessionTtlMs }),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.web.secureCookies,
      maxAge: config.web.sessionTtlMs,
    },
  });

  // Behind a local HTTPS tunnel (e.g. Tailscale Funnel) that does not send X-Forwarded-Proto, every request
  // reaching a loopback-only server came through the tunnel, so it is safe to mark it as HTTPS.
  if (config.web.trustProxy && config.web.secureCookies && ['127.0.0.1', '::1', 'localhost'].includes(config.web.host)) {
    app.use((req, res, next) => {
      if (!req.headers['x-forwarded-proto']) req.headers['x-forwarded-proto'] = 'https';
      next();
    });
  }

  // O webhook da Meta é assinado sobre o corpo exato: guarda uma cópia antes de ler o JSON.
  app.use(express.json({ limit: '300kb', verify: (req, res, buf) => { if (req.originalUrl.startsWith('/api/hooks/')) req.rawBody = buf.toString('utf8'); } }));
  app.use(sessionMiddleware);

  app.use('/auth/oauth', require('../routes/oauth'));
  app.use('/auth', authRoutes);
  app.use('/api', createApiRouter(client, bridge));

  // Static assets
  const chartJsPath = path.join(path.dirname(require.resolve('chart.js')), 'chart.umd.min.js');
  app.get('/vendor/chart.js', (req, res) => res.sendFile(chartJsPath, { maxAge: config.isProduction ? '7d' : 0 }));
  // Privacy policy (LGPD): a template filled with this deployment's settings.
  app.get(['/privacidade', '/privacy', '/privacy.html'], (req, res) => {
    if (req.path !== '/privacidade') return res.redirect(301, '/privacidade');
    res.type('html').send(renderPrivacy());
  });
  // No max-age: browsers revalidate with ETag, so a new deploy shows up on the next page load.
  app.use(express.static(PUBLIC_DIR, { index: false, maxAge: 0 }));

  // Pages
  app.get('/', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
  app.get(['/dashboard', '/dashboard/*'], (req, res) => {
    if (!req.session?.user && !req.session?.admin && !req.session?.client) return res.redirect('/auth/login');
    return res.sendFile(path.join(PUBLIC_DIR, 'app.html'));
  });
  // Login do dono com usuário e senha (ADMIN_USERNAME / ADMIN_PASSWORD): mesma tela da área do cliente.
  app.get(['/vendas', '/planos', '/comprar'], (req, res) => {
    if (req.path !== '/vendas') return res.redirect(301, '/vendas');
    return res.sendFile(path.join(PUBLIC_DIR, 'vendas.html'));
  });
  app.get('/dono', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'cliente.html')));
  app.get(['/cliente', '/clientes'], (req, res) => {
    if (req.path !== '/cliente') return res.redirect(301, '/cliente');
    return res.sendFile(path.join(PUBLIC_DIR, 'cliente.html'));
  });
  // Ranking público de níveis (o servidor precisa ligar a opção no painel).
  app.get('/ranking/:guildId', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'ranking.html')));
  // DRN Suporte (tickets) e DRN Assistente
  app.get(['/suporte', '/suporte/t/:token'], (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'suporte.html')));
  app.get('/assistente', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'assistente.html')));
  app.get('/c/:key', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'chat-page.html')));
  app.get('/health', (req, res) => res.json({ ok: true, bot: client.isReady() }));

  app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html')));
  app.use(errorHandler);

  const server = http.createServer(app);
  const io = setupSocket(server, sessionMiddleware, client, bridge);

  function listen() {
    return new Promise((resolve) => {
      server.listen(config.web.port, config.web.host, () => {
        logger.info(`Painel disponível em ${config.web.baseUrl} (porta ${config.web.port}).`);
        resolve();
      });
    });
  }

  return { app, server, io, listen };
}

module.exports = { createServer };
