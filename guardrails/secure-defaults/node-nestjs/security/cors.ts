// CORS: an explicit allowlist (CORS_ORIGINS). Empty list = no cross-origin browser access.
// Never "*", never reflect any origin.

import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export function corsOptions(allowedOrigins: readonly string[]): CorsOptions {
  const allowed = new Set(allowedOrigins);
  return {
    origin: (origin, callback) => callback(null, origin !== undefined && allowed.has(origin)),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type', 'x-request-id'],
    exposedHeaders: ['x-request-id'],
    credentials: false,
    maxAge: 600,
  };
}
