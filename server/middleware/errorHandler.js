export class ApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.extra = extra;
  }
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: err.message,
      ...err.extra,
    });
  }

  // PostgreSQL constraint violations fallback
  if (err && err.code === '23505') {
    return res.status(409).json({
      error: 'Conflict: duplicate or concurrent record detected.',
      detail: err.detail || undefined,
    });
  }
  if (err && err.code === '23514') {
    return res.status(400).json({
      error: 'Validation constraint failed on submitted data.',
      constraint: err.constraint || undefined,
    });
  }

  console.error('[CSPC A.C.C.E.S.S. API Error]', err);
  return res.status(500).json({
    error: err?.message && process.env.NODE_ENV !== 'production'
      ? err.message
      : 'Internal server error.',
  });
}
