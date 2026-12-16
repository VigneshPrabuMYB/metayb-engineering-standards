// Features declare their routes as data (AUTHORIZATION.md, route table decided in PLAN R17):
//
//   export const notesFeature = defineFeature({
//     name: 'notes',
//     policy: { 'notes.get': { user: 'own', admin: 'any' } },
//     routes: ({ access }) => [
//       route({ method: 'GET', path: '/notes/:id', action: 'notes.get', params: NoteId,
//               handler: ({ params }, { scope }) => repository.find(scope, params.id) }),
//     ],
//   });
//
// Core mounts every route under /v1 and runs, in order: per-route rate limit, login (401), policy
// (403), input validation (400), then the handler. Features never touch req or res. The app refuses
// to start if a route breaks a rule or was added any other way (route-table.ts).

import type { z } from 'zod';
import type { PolicyRows } from '../auth/policy.js';
import type { Scope } from '../auth/types.js';
import type { AppConfig } from '../config/config.js';
import type { Database } from '../db/database.js';
import type { ScopedAccess } from '../db/scoped-access.js';
import type { HttpClient } from '../http/http-client.js';
import type { AuditLogger, Logger } from '../logging/logger.js';
import type { ParsedInput } from '../validation/validation.js';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Schema = z.ZodType | undefined;
type Parsed<S extends Schema> = S extends z.ZodType ? z.output<S> : Record<string, never>;

export interface RouteInput<P extends Schema, Q extends Schema, B extends Schema, H extends Schema> {
  params: Parsed<P>;
  query: Parsed<Q>;
  body: Parsed<B>;
  /** Only the headers the route declares, validated. */
  headers: Parsed<H>;
}

export interface RouteContext {
  /** The caller's scope for this action: pass it to the repository (ownerFilter / ScopedAccess). */
  scope: Scope;
}

interface RouteBase<P extends Schema, Q extends Schema, B extends Schema, H extends Schema> {
  method: HttpMethod;
  /** Path under /v1, Express syntax: '/notes/:id'. */
  path: string;
  /** z.strictObject(...) for params, query and headers; body too, except vendor data on a machine route. */
  params?: P;
  query?: Q;
  body?: B;
  headers?: H;
  /** A stricter limit for this route, on top of the global one: limit per client per perSeconds (60). */
  rateLimit?: { limit: number; perSeconds?: number };
  /** Success status. Default: 201 for POST, 200 otherwise; 204 when the handler returns nothing. */
  status?: number;
}

export interface ProtectedRoute<
  P extends Schema,
  Q extends Schema,
  B extends Schema,
  H extends Schema,
> extends RouteBase<P, Q, B, H> {
  /** The API id from APPLICATION.md, e.g. 'notes.get'. Needs a policy row. */
  action: string;
  public?: undefined;
  /** A registered machine caller (webhook, scheduler) instead of a user login. */
  caller?: string;
  handler: (input: RouteInput<P, Q, B, H>, context: RouteContext) => unknown;
}

export interface PublicRoute<P extends Schema, Q extends Schema, B extends Schema, H extends Schema> extends RouteBase<
  P,
  Q,
  B,
  H
> {
  /** Why this route needs no login; also justified in APPLICATION.md. Public routes return no private data. */
  public: string;
  action?: undefined;
  caller?: undefined;
  handler: (input: RouteInput<P, Q, B, H>) => unknown;
}

/** A route as core stores it, with the types erased. */
export interface RouteDefinition extends RouteBase<z.ZodType | undefined, Schema, Schema, Schema> {
  action?: string;
  public?: string;
  caller?: string;
  handler: (input: ParsedInput, context: RouteContext) => unknown;
}

export function route<
  P extends Schema = undefined,
  Q extends Schema = undefined,
  B extends Schema = undefined,
  H extends Schema = undefined,
>(definition: ProtectedRoute<P, Q, B, H>): RouteDefinition;
export function route<
  P extends Schema = undefined,
  Q extends Schema = undefined,
  B extends Schema = undefined,
  H extends Schema = undefined,
>(definition: PublicRoute<P, Q, B, H>): RouteDefinition;
export function route(definition: object): RouteDefinition {
  return Object.freeze({ ...definition }) as RouteDefinition;
}

/** What features get from core. `db` connects on first use. */
export interface CoreServices {
  readonly config: AppConfig;
  readonly logger: Logger;
  readonly audit: AuditLogger;
  readonly access: ScopedAccess;
  readonly http: HttpClient;
  readonly db: Database;
}

export interface Feature {
  /** Lower-case words; every action of the feature starts with `<name>.`. */
  readonly name: string;
  readonly policy?: PolicyRows;
  readonly routes: (services: CoreServices) => readonly RouteDefinition[];
}

export function defineFeature(feature: Feature): Feature {
  return Object.freeze({ ...feature });
}

/** One route of the running app, as the route-table test and the startup checks see it. */
export interface RouteInfo {
  readonly method: HttpMethod;
  /** Full path, e.g. '/v1/notes/:id'. */
  readonly path: string;
  readonly feature: string;
  readonly action?: string;
  readonly public?: string;
  readonly caller?: string;
}
