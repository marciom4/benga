'use strict';

const { DiscordAPIError } = require('discord.js');
const { HttpError } = require('../../utils/httpError');
const logger = require('../../utils/logger')('http');

const DISCORD_MESSAGES = {
  50001: 'O bot não tem acesso a este canal.',
  50013: 'O bot não tem permissão suficiente para esta ação.',
  50035: 'O Discord rejeitou os dados enviados (verifique URLs, emojis e limites de caracteres).',
  10003: 'Canal não encontrado.',
  10008: 'Mensagem não encontrada.',
  10011: 'Cargo não encontrado.',
  10013: 'Usuário não encontrado.',
  50007: 'Não é possível enviar mensagens privadas para este usuário.',
};

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  if (err instanceof DiscordAPIError) {
    logger.warn(`Erro da API do Discord (${err.code}) em ${req.method} ${req.originalUrl}: ${err.message}`);
    return res.status(400).json({ error: DISCORD_MESSAGES[err.code] || `Discord: ${err.message}` });
  }
  if (err?.name === 'ZodError') return res.status(400).json({ error: err.issues?.[0]?.message || 'Dados inválidos', details: err.issues });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Requisição muito grande.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
  if (err?.key && err.constructor?.name === 'ModerationError') {
    const { t } = require('../../utils/i18n');
    return res.status(400).json({ error: t(req.params?.guildId, err.key, err.vars) });
  }
  logger.error(`Erro em ${req.method} ${req.originalUrl}`, err);
  return res.status(500).json({ error: 'Erro interno do servidor.' });
}

module.exports = { errorHandler };
