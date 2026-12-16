// CORS: an explicit allowlist (CORS_ORIGINS). Empty list = no cross-origin browser access.
// Never "*", never reflect any origin. A header a route declares (e.g. idempotency-key) must be
// listed in allowedHeaders for browsers to send it.

import type { CorsOptions } from 'cors';

export function corsOptions(allowedOrigins: readonly string[]): CorsOptions {
  const allowed = new Set(allowedOrigins);
  return {
    origin: (origin, callback) => callback(null, origin !== undefined && allowed.has(origin)),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type', 'x-request-id', 'idempotency-key'],
    exposedHeaders: ['x-request-id'],
    credentials: false,
    maxAge: 600,
  };
}
