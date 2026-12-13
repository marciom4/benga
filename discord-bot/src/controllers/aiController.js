'use strict';

const ai = require('../systems/ai');
const repo = require('../database/repositories/ai');
const { HttpError } = require('../utils/httpError');

function stats(req, res) {
  res.json(ai.stats(req.guild.id));
}

function events(req, res) {
  const kind = ['answer', 'flag', 'test'].includes(req.query.kind) ? req.query.kind : undefined;
  const rows = repo.events(req.guild.id, { kind, limit: 100 }).map((e) => {
    let extra = {};
    if (e.kind === 'flag') {
      try { extra = JSON.parse(e.summary || '{}'); } catch { extra = {}; }
    }
    return { ...e, ...extra, categoryLabel: extra.category ? ai.CATEGORY_LABEL[extra.category] : null };
  });
  res.json({ rows });
}

async function test(req, res) {
  const question = String(req.body?.question || '').trim();
  if (question.length < 2) throw new HttpError(400, 'Escreva uma pergunta para testar.');
  if (question.length > 1500) throw new HttpError(400, 'A pergunta pode ter no máximo 1500 caracteres.');
  if (!ai.isConfigured()) throw new HttpError(400, 'A IA não está configurada: falta a variável ANTHROPIC_API_KEY no bot.');
  try {
    const answer = await ai.answer(req.guild, question);
    repo.addEvent({ guild_id: req.guild.id, kind: 'test', user_id: req.actor?.id || null, summary: question.slice(0, 300) });
    res.json({ answer });
  } catch (err) {
    throw new HttpError(err instanceof ai.AiError && err.code === 'limit' ? 429 : 502, ai.errorText(req.guild.id, err));
  }
}

module.exports = { stats, events, test };
