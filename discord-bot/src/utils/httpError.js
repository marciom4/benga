'use strict';

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Wraps async route handlers so errors reach the error middleware. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Validates data with a zod schema, throwing a 400 HttpError with readable details. */
function validate(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    const first = details[0];
    throw new HttpError(400, first ? `${first.path ? `${first.path}: ` : ''}${first.message}` : 'Dados inválidos', details);
  }
  return result.data;
}

function pagination(query, defaultSize = 25) {
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize, 10) || defaultSize));
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  return { page, pageSize, limit: pageSize, offset: (page - 1) * pageSize };
}

const paged = ({ rows, total }, { page, pageSize }) => ({ rows, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) });

const str = (v, max = 100) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

module.exports = { HttpError, asyncHandler, validate, pagination, paged, str };
