// Everything applied to the HTTP app, used by main.ts AND by the test app, so tests run against
// exactly the security setup that production runs.

import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AppConfig,
  AppLogger,
  applySecurity,
  GlobalErrorFilter,
  createValidationPipe,
  hasValidLogin,
  installFallbacks,
  requestContextMiddleware,
  TokenVerifier,
} from './core';

export const API_PREFIX = 'v1';

/** Configures and initialises the app (routes included). main.ts then calls listen(). */
export async function configureApp(app: NestExpressApplication): Promise<void> {
  const config = app.get(AppConfig);
  const logger = app.get(AppLogger);
  app.useLogger(logger);
  app.use(requestContextMiddleware);
  applySecurity(app, config);
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(createValidationPipe());
  const errors = new GlobalErrorFilter(logger, { hasValidLogin: hasValidLogin(app.get(TokenVerifier)) });
  app.useGlobalFilters(errors);
  app.enableShutdownHooks();
  await app.init();
  installFallbacks(app, errors); // after init: behind Nest's routes and handlers
}
