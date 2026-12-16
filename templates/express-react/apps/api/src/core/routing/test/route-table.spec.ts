import express from 'express';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { assertOnlyTableRoutes, buildRouteTable, RouteTableError } from '../route-table.js';
import { defineFeature, route, type Feature } from '../routes.js';

const ok = () => ({ ok: true });
const services = {} as never; // the route factories below need no services
const strictId = z.strictObject({ id: z.uuid() });

const notes = defineFeature({
  name: 'notes',
  policy: { 'notes.get': { user: 'own', admin: 'any' }, 'notes.create': { user: 'own' } },
  routes: () => [
    route({ method: 'GET', path: '/notes/:id', action: 'notes.get', params: strictId, handler: ok }),
    route({
      method: 'POST',
      path: '/notes',
      action: 'notes.create',
      body: z.strictObject({ text: z.string() }),
      handler: ok,
    }),
  ],
});
const health = defineFeature({
  name: 'health',
  routes: () => [route({ method: 'GET', path: '/health', public: 'uptime checks; returns no data', handler: ok })],
});

function problems(features: Feature[], machineCallers: string[] = []): string[] {
  try {
    buildRouteTable(features, services, { machineCallers });
  } catch (e) {
    expect(e).toBeInstanceOf(RouteTableError);
    return (e as RouteTableError).problems;
  }
  return [];
}

const one = (name: string, def: object, policy: object = {}) =>
  defineFeature({ name, policy: policy as never, routes: () => [def as never] });

describe('buildRouteTable (AUTHORIZATION.md A1-A6, route table R17)', () => {
  it('lists every route with its method, full path, action or public reason and feature', () => {
    const { routes, policies } = buildRouteTable([health, notes], services, { machineCallers: [] });
    expect(
      routes.map(({ method, path, action, public: reason, feature }) => ({ method, path, action, reason, feature })),
    ).toEqual([
      {
        method: 'GET',
        path: '/v1/health',
        action: undefined,
        reason: 'uptime checks; returns no data',
        feature: 'health',
      },
      { method: 'GET', path: '/v1/notes/:id', action: 'notes.get', reason: undefined, feature: 'notes' },
      { method: 'POST', path: '/v1/notes', action: 'notes.create', reason: undefined, feature: 'notes' },
    ]);
    expect(policies.has('notes.get')).toBe(true);
  });

  it('refuses a route with neither an action nor a public reason, or with both', () => {
    expect(problems([one('leaky', { method: 'GET', path: '/leaky', handler: ok })])).toEqual([
      'GET /v1/leaky (leaky): needs an action or a public reason',
    ]);
    expect(
      problems([
        one(
          'both',
          { method: 'GET', path: '/both', action: 'both.get', public: 'x', handler: ok },
          { 'both.get': { user: 'own' } },
        ),
      ]),
    ).toEqual(['GET /v1/both (both): has both an action and a public reason']);
    expect(problems([one('blank', { method: 'GET', path: '/blank', public: '  ', handler: ok })])).toEqual([
      'GET /v1/blank (blank): needs an action or a public reason',
    ]);
  });
});

describe('buildRouteTable: actions and schemas', () => {
  it('refuses an action without a policy row, and an action named for another feature', () => {
    expect(problems([one('orphan', { method: 'GET', path: '/orphan', action: 'orphan.get', handler: ok })])).toEqual([
      'GET /v1/orphan (orphan): action "orphan.get" has no policy row',
    ]);
    expect(
      problems([
        one(
          'notes',
          { method: 'GET', path: '/x', action: 'things.get', handler: ok },
          { 'things.get': { user: 'own' } },
        ),
      ]),
    ).toEqual([
      'GET /v1/x (notes): action "things.get" must start with "notes."',
      'policy of notes: action "things.get" must start with "notes."',
    ]);
  });

  it('refuses request schemas that are not strict objects (unknown fields must get 400)', () => {
    const loose = one(
      'loose',
      { method: 'POST', path: '/loose', action: 'loose.create', body: z.object({ a: z.string() }), handler: ok },
      {
        'loose.create': { user: 'own' },
      },
    );
    expect(problems([loose])).toEqual(['POST /v1/loose (loose): body schema must be z.strictObject(...)']);
  });
});

describe('buildRouteTable: machine callers, names and duplicates', () => {
  it('refuses a machine caller that is not registered, and a machine route without an action', () => {
    const webhook = (extra: object) =>
      one(
        'billing',
        { method: 'POST', path: '/billing/events', caller: 'billing-webhook', handler: ok, ...extra },
        {
          'billing.receive': { system: 'any' },
        },
      );
    expect(problems([webhook({ action: 'billing.receive' })])).toEqual([
      'POST /v1/billing/events (billing): machine caller "billing-webhook" is not registered',
    ]);
    expect(problems([webhook({ action: 'billing.receive' })], ['billing-webhook'])).toEqual([]);
    // A webhook payload is vendor data: typed, not strict (decided 2026-12-14). Everything else stays strict.
    const vendorBody = z.object({ event: z.string() });
    expect(problems([webhook({ action: 'billing.receive', body: vendorBody })], ['billing-webhook'])).toEqual([]);
    expect(problems([webhook({ public: 'x' })], ['billing-webhook'])).toEqual([
      'POST /v1/billing/events (billing): a machine route needs an action, never a public reason',
    ]);
  });

  it('refuses the same method and path twice, and a feature name that is not lower-case words', () => {
    expect(problems([notes, notes])).toContain('feature "notes" is defined twice');
    expect(problems([one('Bad_Name', { method: 'GET', path: '/x', public: 'x', handler: ok })])).toContain(
      'feature "Bad_Name": name must be lower-case words, e.g. "notes" or "order-items"',
    );
  });

  it('reports every problem at once', () => {
    const leaky = one('leaky', { method: 'GET', path: '/leaky', handler: ok });
    const orphan = one('orphan', { method: 'GET', path: '/orphan', action: 'orphan.get', handler: ok });
    expect(problems([leaky, orphan])).toHaveLength(2);
  });
});

describe('assertOnlyTableRoutes ("added any other way" refuses to start)', () => {
  it('passes when the app holds exactly the table routes, and names any extra route', () => {
    const { routes } = buildRouteTable([health], services, { machineCallers: [] });
    const app = express();
    const v1 = express.Router();
    v1.get('/health', ok);
    app.use('/v1', v1);
    expect(() => assertOnlyTableRoutes(app, routes)).not.toThrow();
    app.get('/v1/sneaky', ok);
    expect(() => assertOnlyTableRoutes(app, routes)).toThrow(/GET \/v1\/sneaky/);
  });
});
