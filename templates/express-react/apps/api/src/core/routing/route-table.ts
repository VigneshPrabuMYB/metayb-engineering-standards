// Startup checks of the route table (AUTHORIZATION.md A1-A6). The app refuses to start, listing every
// problem at once, when a route:
//   - has neither an action nor a public reason, or both;
//   - names an action that is not an API id of its feature, or that has no policy row;
//   - names a machine caller that is not registered, or is a public machine route;
//   - reads input without a strict schema (unknown fields must get 400);
//   - repeats another route's method and path;
// or when the running app holds a route that is not in the table.

import type { Express } from 'express';
import { definePolicy, PolicyRegistry } from '../auth/policy.js';
import { isStrictObject } from '../validation/validation.js';
import type { CoreServices, Feature, RouteDefinition, RouteInfo } from './routes.js';

export const API_PREFIX = '/v1';
const FEATURE_NAME = /^[a-z][a-z0-9-]*$/;
const ACTION_ID = /^[a-z][a-z0-9-]*\.[a-z][a-zA-Z0-9-]*$/;

export class RouteTableError extends Error {
  constructor(readonly problems: string[]) {
    super(`The route table is invalid:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'RouteTableError';
  }
}

export interface TableRoute extends RouteInfo {
  /** Path inside the /v1 router. */
  readonly localPath: string;
  readonly definition: RouteDefinition;
}

interface Check {
  policies: PolicyRegistry;
  machineCallers: readonly string[];
}

const label = (route: { method: string; path: string }) => `${route.method} ${route.path}`;

function accessProblems(def: RouteDefinition, feature: string, check: Check): string[] {
  const reason = typeof def.public === 'string' ? def.public.trim() : '';
  if (def.caller !== undefined) {
    const problems = check.machineCallers.includes(def.caller)
      ? []
      : [`machine caller "${def.caller}" is not registered`];
    if (def.public !== undefined || def.action === undefined)
      return [...problems, 'a machine route needs an action, never a public reason'];
    return [...problems, ...actionProblems(def.action, feature, check)];
  }
  if (def.action !== undefined && def.public !== undefined) return ['has both an action and a public reason'];
  if (def.action === undefined) return reason ? [] : ['needs an action or a public reason'];
  return actionProblems(def.action, feature, check);
}

function actionProblems(action: string, feature: string, check: Check): string[] {
  if (!ACTION_ID.test(action)) return [`action "${action}" is not an API id like "notes.get"`];
  if (!action.startsWith(`${feature}.`)) return [`action "${action}" must start with "${feature}."`];
  return check.policies.has(action) ? [] : [`action "${action}" has no policy row`];
}

function schemaProblems(def: RouteDefinition): string[] {
  const parts = ['params', 'query', 'headers', 'body'] as const;
  // Vendor data (a webhook payload) is typed, not strict (decided 2026-12-14); everything else is strict.
  const mustBeStrict = (part: (typeof parts)[number]) => !(part === 'body' && def.caller !== undefined);
  return parts
    .filter((part) => def[part] !== undefined && mustBeStrict(part) && !isStrictObject(def[part]))
    .map((part) => `${part} schema must be z.strictObject(...)`);
}

function policyProblems(feature: Feature, policies: PolicyRegistry): string[] {
  const rows = feature.policy ?? {};
  const problems = Object.keys(rows)
    .filter((action) => !action.startsWith(`${feature.name}.`))
    .map((action) => `policy of ${feature.name}: action "${action}" must start with "${feature.name}."`);
  try {
    policies.add(definePolicy(rows));
  } catch (e) {
    problems.push(`policy of ${feature.name}: ${(e as Error).message}`);
  }
  return problems;
}

function tableRoute(def: RouteDefinition, feature: string): TableRoute {
  return Object.freeze({
    method: def.method,
    path: `${API_PREFIX}${def.path}`,
    localPath: def.path,
    feature,
    definition: def,
    ...(def.action !== undefined ? { action: def.action } : {}),
    ...(def.public !== undefined ? { public: def.public } : {}),
    ...(def.caller !== undefined ? { caller: def.caller } : {}),
  });
}

function uniqueFeatures(features: readonly Feature[], problems: string[]): Feature[] {
  const seen = new Set<string>();
  return features.filter((feature) => {
    if (!FEATURE_NAME.test(feature.name)) {
      problems.push(`feature "${feature.name}": name must be lower-case words, e.g. "notes" or "order-items"`);
    }
    if (seen.has(feature.name)) {
      problems.push(`feature "${feature.name}" is defined twice`);
      return false;
    }
    seen.add(feature.name);
    return true;
  });
}

/** Collects every feature's policy rows and routes; throws RouteTableError listing every problem. */
export function buildRouteTable(
  features: readonly Feature[],
  services: CoreServices,
  options: { machineCallers: readonly string[] },
): { routes: TableRoute[]; policies: PolicyRegistry } {
  const problems: string[] = [];
  const policyIssues: string[] = [];
  const policies = new PolicyRegistry();
  const unique = uniqueFeatures(features, problems);
  for (const feature of unique) policyIssues.push(...policyProblems(feature, policies));
  const check: Check = { policies, machineCallers: options.machineCallers };
  const routes: TableRoute[] = [];
  const paths = new Set<string>();
  for (const feature of unique) {
    for (const def of feature.routes(services)) {
      const entry = tableRoute(def, feature.name);
      const where = `${label(entry)} (${feature.name})`;
      if (!def.path.startsWith('/')) problems.push(`${where}: path must start with "/"`);
      if (paths.has(label(entry))) problems.push(`${label(entry)} is defined twice`);
      paths.add(label(entry));
      problems.push(
        ...[...accessProblems(def, feature.name, check), ...schemaProblems(def)].map((p) => `${where}: ${p}`),
      );
      routes.push(entry);
    }
  }
  problems.push(...policyIssues);
  if (problems.length > 0) throw new RouteTableError(problems);
  return { routes, policies };
}

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
  handle?: { stack?: Layer[] };
  rawPath?: unknown;
}

function mountedRoutes(stack: readonly Layer[], prefix: string): string[] {
  return stack.flatMap((layer) => {
    if (layer.route) {
      const { path, methods } = layer.route;
      return Object.keys(methods).map((m) => `${m === '_all' ? 'ALL' : m.toUpperCase()} ${prefix}${path}`);
    }
    if (!layer.handle?.stack) return [];
    const mount = typeof layer.rawPath === 'string' && layer.rawPath !== '/' ? layer.rawPath : '';
    return mountedRoutes(layer.handle.stack, `${prefix}${mount}`);
  });
}

/** Refuses an app that holds a route the table does not list (a route added any other way). */
export function assertOnlyTableRoutes(app: Express, routes: readonly RouteInfo[]): void {
  const table = new Set(routes.map(label));
  const stack = (app as unknown as { router: { stack: Layer[] } }).router.stack;
  const extra = mountedRoutes(stack, '').filter((r) => !table.has(r));
  if (extra.length > 0) throw new RouteTableError(extra.map((r) => `${r} was added outside the route table`));
}
