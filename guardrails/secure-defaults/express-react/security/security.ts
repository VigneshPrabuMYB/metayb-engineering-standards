// Applies the HTTP-level secure defaults once, before any route (src/core/routing/http-app.ts).
// The project owns this code; changing a default needs an approved exception.

import cors from 'cors';
import express, { type Express } from 'express';
import type { AppConfig } from '../config/config.js';
import { corsOptions } from './cors.js';
import { csrfOriginCheck } from './csrf.js';
import { noStore, securityHeaders } from './headers.js';
import { rateLimitMiddleware } from './rate-limit.js';

const ONE_MINUTE_MS = 60_000;

// The exact bytes of each JSON body, for signature checks on machine routes (src/core/auth/machine.ts).
const rawBodies = new WeakMap<object, Buffer>();

export function rawBodyOf(req: object): Buffer | undefined {
  return rawBodies.get(req);
}

/** Proxy trust, headers, no-store, CORS allowlist, global rate limit, CSRF origin check, body size limits. */
export function applySecurity(app: Express, config: AppConfig): void {
  // Hop count, never `true`: with `true` any client could fake its IP with X-Forwarded-For.
  app.set('trust proxy', config.security.trustProxyHops);
  app.disable('x-powered-by'); // no server fingerprint (helmet also removes it)
  app.use(securityHeaders());
  app.use(noStore);
  app.use(cors(corsOptions(config.security.corsOrigins)));
  // Before routing and before the body is read: counts every request, and a flood never gets parsed.
  app.use(rateLimitMiddleware({ limit: config.security.rateLimitPerMinute, windowMs: ONE_MINUTE_MS }));
  app.use(csrfOriginCheck(config.security.corsOrigins));
  app.use(
    express.json({
      limit: config.security.bodyLimit,
      verify: (req, _res, buf) => {
        rawBodies.set(req, buf);
      },
    }),
  );
  app.use(express.urlencoded({ limit: config.security.bodyLimit, extended: false }));
}
