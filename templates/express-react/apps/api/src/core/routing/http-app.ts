// Builds the Express app from the features: secure defaults first, then the route table under /v1,
// then the catch-all and the one error handler. Every route runs the same chain:
//   per-route rate limit -> login (401) -> policy (403) -> input validation (400) -> handler.

import express, { type Express, type Request, type Response, type Router } from 'express';
import { actorFromHeader, hasValidLogin } from '../auth/login.js';
import type { MachineVerifier } from '../auth/machine.js';
import { Authorizer } from '../auth/policy.js';
import { OidcJwtVerifier, type TokenVerifier } from '../auth/token-verifier.js';
import type { Scope } from '../auth/types.js';
import type { AppConfig } from '../config/config.js';
import { createDatabase, type Database } from '../db/database.js';
import { ScopedAccess } from '../db/scoped-access.js';
import { errorHandler, RouteNotFound } from '../errors/error-handler.js';
import { HttpClient } from '../http/http-client.js';
import { AuditLogger, createPinoLogger, type LogDestination, Logger } from '../logging/logger.js';
import { requestContextMiddleware } from '../logging/request-context.js';
import { requestLog } from '../logging/request-log.js';
import { checkLimit, FixedWindowLimiter } from '../security/rate-limit.js';
import { applySecurity, rawBodyOf } from '../security/security.js';
import { validateInput } from '../validation/validation.js';
import { buildOpenApi, type OpenApiDocument, type OpenApiInfo } from './openapi.js';
import { API_PREFIX, assertOnlyTableRoutes, buildRouteTable, type TableRoute } from './route-table.js';
import type { CoreServices, Feature, RouteInfo } from './routes.js';

export interface HttpAppOptions {
  config: AppConfig;
  features: readonly Feature[];
  /** Webhooks, schedulers and services allowed to call routes that name them (`caller`). */
  machineCallers?: readonly MachineVerifier[];
  /** Where log lines go (default: stdout). */
  logDestination?: LogDestination;
}

export interface HttpApp {
  readonly app: Express;
  readonly routes: readonly RouteInfo[];
  readonly services: CoreServices;
  /** The OpenAPI description of every route (for npm run scan); never served by the app. */
  openApi(info: OpenApiInfo): OpenApiDocument;
  /** Releases what the app holds (database connections). */
  close(): Promise<void>;
}

interface Chain {
  verifier: TokenVerifier;
  authorizer: Authorizer;
  callers: ReadonlyMap<string, MachineVerifier>;
}

function createServices(config: AppConfig, logDestination?: LogDestination) {
  const pinoLogger = createPinoLogger(config.logLevel, logDestination);
  const logger = new Logger(pinoLogger);
  const audit = new AuditLogger(pinoLogger);
  let db: Database | undefined;
  const services: CoreServices = {
    config,
    logger,
    audit,
    access: new ScopedAccess(audit),
    http: new HttpClient(config, logger),
    get db() {
      db ??= createDatabase(config);
      return db;
    },
  };
  return { services, disconnect: async () => db?.$disconnect() };
}

function callerMap(verifiers: readonly MachineVerifier[]): Map<string, MachineVerifier> {
  const map = new Map<string, MachineVerifier>();
  for (const verifier of verifiers) {
    if (map.has(verifier.name)) throw new Error(`Machine caller "${verifier.name}" is registered twice.`);
    map.set(verifier.name, verifier);
  }
  return map;
}

async function scopeOf(route: TableRoute, req: Request, chain: Chain): Promise<Scope | undefined> {
  if (route.action === undefined) return undefined; // public route
  const machine = route.caller === undefined ? undefined : chain.callers.get(route.caller);
  const actor = machine
    ? await machine.verify({ headers: req.headers, rawBody: rawBodyOf(req) })
    : await actorFromHeader(chain.verifier, req.headers.authorization);
  return chain.authorizer.authorize(actor, route.action);
}

function mountRoute(router: Router, route: TableRoute, chain: Chain): void {
  const def = route.definition;
  const limiter = def.rateLimit && new FixedWindowLimiter(def.rateLimit.limit, (def.rateLimit.perSeconds ?? 60) * 1000);
  const status = def.status ?? (def.method === 'POST' ? 201 : 200);
  const method = def.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
  router[method](route.localPath, async (req: Request, res: Response) => {
    const limited = limiter && checkLimit(limiter, req, res, Date.now());
    if (limited) throw limited;
    const scope = await scopeOf(route, req, chain);
    const input = validateInput(def, { params: req.params, query: req.query, body: req.body, headers: req.headers });
    const result = await def.handler(input, { scope: scope as Scope });
    if (result === undefined) res.status(204).end();
    else res.status(status).json(result);
  });
}

/** The Express app for the given features. Throws RouteTableError when a route breaks a rule. */
export function createHttpApp(options: HttpAppOptions): HttpApp {
  const { config } = options;
  const { services, disconnect } = createServices(config, options.logDestination);
  const callers = callerMap(options.machineCallers ?? []);
  const { routes, policies } = buildRouteTable(options.features, services, { machineCallers: [...callers.keys()] });
  const verifier = new OidcJwtVerifier(config.auth);
  const chain: Chain = { verifier, authorizer: new Authorizer(policies), callers };

  const app = express();
  app.use(requestContextMiddleware);
  app.use(requestLog(services.logger));
  applySecurity(app, config);
  const v1 = express.Router();
  for (const route of routes) mountRoute(v1, route, chain);
  app.use(API_PREFIX, v1);
  app.use((_req, _res, next) => next(new RouteNotFound()));
  app.use(errorHandler(services.logger, { hasValidLogin: hasValidLogin(verifier) }));
  assertOnlyTableRoutes(app, routes);
  return {
    app,
    routes,
    services,
    openApi: (info) => buildOpenApi(routes, info),
    close: async () => void (await disconnect()),
  };
}
