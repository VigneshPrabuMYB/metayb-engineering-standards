// The public entry of src/core. Features import core ONLY from here (dependency-cruiser enforces it).

export { hmacSignature, type MachineRequest, type MachineVerifier, serviceKey } from './auth/machine.js';
export { definePolicy, inScope, ownerFilter, type Policy, type PolicyRows } from './auth/policy.js';
export * from './auth/types.js';

export { type AppConfig, ConfigError, loadConfig } from './config/config.js';

export type { Database } from './db/database.js';
export { type OwnedRow, ScopedAccess, type ScopeWhere } from './db/scoped-access.js';

export * from './errors/errors.js';

export { HttpClient, type HttpRequest, type HttpResponse } from './http/http-client.js';

export { type AuditLogger, type LogFields, type Logger } from './logging/logger.js';
export { currentRequestId } from './logging/request-context.js';

export { createHttpApp, type HttpApp, type HttpAppOptions } from './routing/http-app.js';
export { buildOpenApi, type OpenApiDocument, type OpenApiInfo } from './routing/openapi.js';
export { assertOnlyTableRoutes, RouteTableError } from './routing/route-table.js';
export {
  type CoreServices,
  defineFeature,
  type Feature,
  type HttpMethod,
  route,
  type RouteContext,
  type RouteDefinition,
  type RouteInfo,
  type RouteInput,
} from './routing/routes.js';

export { SECURE_COOKIE, secureCookie, SESSION_COOKIE } from './security/cookies.js';
