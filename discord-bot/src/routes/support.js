'use strict';

/**
 * DRN Suporte (tickets pelo site) e DRN Assistente (página do bot de atendimento).
 * Públicas: abrir ticket, ver e responder pelo link secreto, dados da página do Assistente.
 * Dono: lista, resposta e situação dos tickets na Central.
 */
const { asyncHandler: h, HttpError } = require('../utils/httpError');
const { requireOwner } = require('../dashboard/middleware/auth');
const rateLimit = require('express-rate-limit');

const svc = () => require('../services/support');
const wrap = (fn) => h(async (req, res) => {
  try {
    return await fn(req, res);
  } catch (err) {
    if (err instanceof svc().SupportError) throw new HttpError(err.status, err.message);
    throw err;
  }
});

const base = { standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Muitas tentativas. Espere um pouco e tente de novo.' } };
const createLimiter = rateLimit({ ...base, windowMs: 10 * 60_000, limit: 6 });
const readLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 60 });

/** Dados públicos da página do DRN Assistente (bot de demonstração e link de compra). */
function assistantInfo() {
  const meta = require('./../services/notify').meta;
  const demoId = Number(meta.get('assistant:demo')) || null;
  let demoKey = null;
  if (demoId) {
    const row = require('../database').get().prepare('SELECT public_key, enabled FROM chatbots WHERE id = ?').get(demoId);
    if (row?.enabled) demoKey = row.public_key;
  }
  return { demoKey, buyUrl: String(meta.get('assistant:buyUrl') || '') };
}

const ownerInfo = () => ({ ...assistantInfo(), demoId: Number(require('../services/notify').meta.get('assistant:demo')) || null });

function mountSupportPublic(router) {
  router.post('/support/tickets', createLimiter, wrap((req, res) => res.status(201).json(svc().create(req.body, req.ip))));
  router.get('/support/t/:token', readLimiter, wrap((req, res) => res.json(svc().view(req.params.token))));
  router.post('/support/t/:token/reply', readLimiter, wrap((req, res) => res.json(svc().customerReply(req.params.token, req.body))));
  router.post('/support/t/:token/close', readLimiter, wrap((req, res) => res.json(svc().customerClose(req.params.token))));
  router.get('/public/assistant', h((req, res) => res.json(assistantInfo())));
}

function mountSupportPrivate(router) {
  router.get('/system/support', requireOwner, wrap((req, res) => res.json(svc().list({ status: req.query.status }))));
  router.get('/system/support/:id', requireOwner, wrap((req, res) => res.json({ ...svc().open(req.params.id), link: svc().linkOf(req.params.id) })));
  router.post('/system/support/:id/reply', requireOwner, wrap((req, res) => res.json(svc().staffReply(req.params.id, req.body))));
  router.post('/system/support/:id/status', requireOwner, wrap((req, res) => res.json(svc().setStatus(req.params.id, req.body?.status))));
  router.post('/system/support/:id/remove', requireOwner, wrap((req, res) => { svc().remove(req.params.id); res.json({ ok: true }); }));
  // Página do Assistente: bot de demonstração e link de compra
  router.get('/system/assistant', requireOwner, h((req, res) => res.json(ownerInfo())));
  router.put('/system/assistant', requireOwner, h((req, res) => {
    const meta = require('../services/notify').meta;
    const id = req.body?.demoId ? Number(req.body.demoId) : null;
    if (id && !require('../database').get().prepare('SELECT id FROM chatbots WHERE id = ?').get(id)) throw new HttpError(404, 'Bot não encontrado.');
    const url = String(req.body?.buyUrl || '').trim();
    if (url && !/^https:\/\/[^\s]{4,300}$/.test(url)) throw new HttpError(400, 'O link de compra precisa começar com https://');
    meta.set('assistant:demo', id);
    meta.set('assistant:buyUrl', url);
    res.json(ownerInfo());
  }));
}

module.exports = { mountSupportPublic, mountSupportPrivate };
