// The public entry of src/core. Features import core ONLY from here (dependency-cruiser enforces it).

export { hasValidLogin } from './auth/access.guard';
export * from './auth/auth.module';
export { Action, CurrentActor, CurrentScope, Public } from './auth/decorators';
export { Authorizer, definePolicy, inScope, ownerFilter, type Policy, PolicyRegistry } from './auth/policy';
export { type RouteInfo, RouteCheck } from './auth/route-check';
export { TokenVerifier } from './auth/token-verifier';
export * from './auth/types';

export { AppConfig } from './config/config';
export { ConfigModule } from './config/config.module';

export * from './db/db.module';
export { PrismaService } from './db/prisma.service';
export { ScopedAccess } from './db/scoped-access';

export * from './errors/errors';
export { type ErrorFilterOptions, GlobalErrorFilter, installFallbacks } from './errors/error.filter';

export { HttpClient, type HttpRequest, type HttpResponse } from './http/http-client';
export { HttpModule } from './http/http.module';

export { AppLogger, AuditLogger } from './logging/logger';
export { LoggingModule } from './logging/logging.module';
export { currentRequestId, requestContextMiddleware } from './logging/request-context';

export { SECURE_COOKIE, secureCookie } from './security/cookies';
export { RouteRateLimit } from './security/rate-limit';
export { applySecurity, SecurityModule } from './security/security';

export { createValidationPipe } from './validation/validation';
