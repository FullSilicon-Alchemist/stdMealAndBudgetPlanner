/**
 * Uniform JSON response envelope matching Assignment 2:
 *   Success: { ok: true, data: ... }
 *   Error:   { ok: false, error: { code, message, fields?, existing? } }
 */

export class AppError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function ok(res, data, status = 200) {
  return res.status(status).json({ ok: true, data });
}

export function fail(res, status, code, message, extra = {}) {
  const error = { code, message };
  if (extra.fields && Object.keys(extra.fields).length > 0) {
    error.fields = extra.fields;
  }
  if (extra.existing) {
    error.existing = extra.existing;
  }
  return res.status(status).json({ ok: false, error });
}

export function validationError(fields, message = 'Please fix the highlighted fields.') {
  return new AppError(422, 'validation_failed', message, { fields });
}
