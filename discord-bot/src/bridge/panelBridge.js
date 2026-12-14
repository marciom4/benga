'use strict';

/**
 * Panel side of the bridge (MODE=panel). Accepts one authenticated bot connection on the
 * Socket.IO namespace "/bridge" and forwards API requests, access checks and live events.
 */
const crypto = require('node:crypto');
const config = require('../config');
const bus = require('../services/eventBus');
const { HttpError } = require('../utils/httpError');
const logger = require('../utils/logger')('bridge');

const OFFLINE_STATUS = { online: false, ping: null, uptime: 0, guilds: 0, users: 0, commands: 0, tag: null, avatar: null, memory: 0, bridge: 'disconnected' };
const REQUEST_TIMEOUT = 30_000;

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const version = require('../config/version');

/** O bot (Discloud) está com um código diferente do painel (Render)? */
function mismatch(code) {
  if (!code) return { bot: 'antiga (sem número)', panel: version.label, botOlder: true };
  if (code.build === version.build) return null;
  return { bot: `v${code.schema} (${code.build})`, panel: version.label, botOlder: code.schema < version.schema, panelOlder: code.schema > version.schema };
}

function createPanelBridge() {
  let botSocket = null;
  let lastStatus = OFFLINE_STATUS;

  function attach(io) {
    const ns = io.of('/bridge');
    ns.use((socket, next) => {
      if (config.bridge.secret.length >= 32 && safeEqual(socket.handshake.auth?.secret, config.bridge.secret)) return next();
      logger.warn(`Conexão de ponte recusada (senha inválida) de ${socket.handshake.address}.`);
      return next(new Error('unauthorized'));
    });
    ns.on('connection', (socket) => {
      if (botSocket && botSocket.id !== socket.id) botSocket.disconnect(true);
      botSocket = socket;
      logger.info('Bot conectado ao painel pela ponte.');
      socket.on('status', (status) => {
        if (status && typeof status === 'object') {
          lastStatus = { ...status, bridge: 'connected', versionMismatch: mismatch(status.code) };
          bus.emit('bot:status');
        }
      });
      socket.on('realtime', (data) => {
        if (data && typeof data.guildId === 'string' && typeof data.event === 'string') bus.emit('realtime', data);
      });
      socket.on('disconnect', (reason) => {
        if (botSocket?.id !== socket.id) return;
        botSocket = null;
        lastStatus = OFFLINE_STATUS;
        logger.warn(`Bot desconectado da ponte: ${reason}.`);
        bus.emit('bot:status');
      });
    });
  }

  const connected = () => !!botSocket?.connected;

  async function request(payload) {
    if (!connected()) throw new HttpError(503, 'O bot não está conectado ao painel no momento. Aguarde alguns segundos e tente novamente.');
    try {
      return await botSocket.timeout(REQUEST_TIMEOUT).emitWithAck('http', payload);
    } catch {
      throw new HttpError(504, 'O bot demorou demais para responder. Tente novamente.');
    }
  }

  async function access(guildId, userId) {
    if (!connected()) return null;
    try {
      return await botSocket.timeout(15_000).emitWithAck('access', { guildId, userId });
    } catch {
      return null;
    }
  }

  async function isOwner(userId) {
    if (!connected()) return false;
    try {
      return (await botSocket.timeout(10_000).emitWithAck('owner', { userId })) === true;
    } catch {
      return false;
    }
  }

  return { attach, request, access, isOwner, connected, status: () => lastStatus, mismatch: () => (connected() ? lastStatus.versionMismatch || null : null) };
}

module.exports = { createPanelBridge, OFFLINE_STATUS };
