'use strict';

const { eventLogs, audit: auditRepo, security } = require('../database/repositories/logs');
const { LOG_TYPES } = require('../config/constants');
const { pagination, paged, str } = require('../utils/httpError');

function list(req, res) {
  const p = pagination(req.query, 50);
  const type = LOG_TYPES[req.query.type] ? req.query.type : undefined;
  res.json(paged(eventLogs.list(req.guild.id, { type, search: str(req.query.search), ...p }), p));
}

function auditList(req, res) {
  const p = pagination(req.query, 50);
  res.json(paged(auditRepo.list(req.guild.id, { module: str(req.query.module, 40), userId: /^\d+$/.test(req.query.user || '') ? req.query.user : undefined, ...p }), p));
}

function securityList(req, res) {
  const p = pagination(req.query, 100);
  res.json(paged(security.list(p), p));
}

module.exports = { list, auditList, securityList };
