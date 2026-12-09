// Applies the secure defaults once, in main.ts and in the test app (src/app.setup.ts).
// The project owns this code; changing a default needs an approved exception.

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppConfig } from '../config/config';
import { corsOptions } from './cors';
import { CsrfOriginGuard } from './csrf.guard';
import { noStore, securityHeaders } from './headers';
import { rateLimitMiddleware } from './rate-limit';

const ONE_MINUTE_MS = 60_000;

/** HTTP-level defaults: proxy trust, headers, no-store, CORS allowlist, global rate limit, body size limits. */
export function applySecurity(app: NestExpressApplication, config: AppConfig): void {
  app.set('trust proxy', config.security.trustProxy);
  app.disable('x-powered-by'); // no server fingerprint (helmet also removes it)
  app.use(securityHeaders());
  app.use(noStore);
  app.enableCors(corsOptions(config.security.corsOrigins));
  // Before routing and before the body is read: counts every request, and a flood never gets parsed.
  app.use(rateLimitMiddleware({ limit: config.security.rateLimitPerMinute, windowMs: ONE_MINUTE_MS }));
  app.useBodyParser('json', { limit: config.security.bodyLimit });
  app.useBodyParser('urlencoded', { limit: config.security.bodyLimit, extended: false });
}

/**
 * The CSRF origin check, and the throttler behind @RouteRateLimit() (per-route limits). The global
 * rate limit is middleware (applySecurity), so it also covers unknown routes.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        throttlers: [{ name: 'default', ttl: ONE_MINUTE_MS, limit: config.security.rateLimitPerMinute }],
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: CsrfOriginGuard }],
})
export class SecurityModule {}
