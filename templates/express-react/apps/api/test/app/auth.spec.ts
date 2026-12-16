// [app][auth] Login is required everywhere unless a route is on the public list (AUTHORIZATION.md).

import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertOnlyTableRoutes, defineFeature, route, type RouteInfo } from '../../src/core/index.js';
import { billingFeature, billingWebhook, probeFeature, signBody } from '../setup/probe.js';
import { createTestApp, type TestApp } from '../setup/test-app.js';

// Every public route in the app. Adding one fails this test until it is listed here, so each new
// public route is a visible change in the PR. Public routes return no private data.
const PUBLIC_ROUTES = ['GET /v1/health'];

const SAMPLE_PARAM = '00000000-0000-4000-8000-000000000000';
const urlOf = (r: RouteInfo) => r.path.replace(/:[A-Za-z0-9_]+/g, SAMPLE_PARAM);
const label = (r: RouteInfo) => `${r.method} ${r.path}`;
const verb = (r: RouteInfo) => r.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Calls every non-public route without a token; returns the ones that did not answer 401. */
async function unprotected(t: TestApp, routes: readonly RouteInfo[]): Promise<string[]> {
  const open: string[] = [];
  for (const r of routes.filter((x) => !x.public)) {
    const res = await t.http()[verb(r)](urlOf(r));
    if (res.status !== 401 || res.body?.error?.code !== 'unauthenticated') open.push(`${label(r)} -> ${res.status}`);
  }
  return open;
}

const ok = () => ({ ok: true });
const leakyFeature = defineFeature({
  name: 'leaky',
  routes: () => [route({ method: 'GET', path: '/leaky', handler: ok } as never)],
});
const orphanFeature = defineFeature({
  name: 'orphan',
  routes: () => [route({ method: 'GET', path: '/orphan', action: 'orphan.get', handler: ok })],
});

describe('[app] login required: the real app', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp()));
  afterAll(() => t.close());

  it('[app][auth] only the routes on the public list skip login', () => {
    expect(
      t.routes
        .filter((r) => r.public)
        .map(label)
        .sort(),
    ).toEqual([...PUBLIC_ROUTES].sort());
  });

  it('[app][auth] every public route states why it is public', () => {
    for (const r of t.routes.filter((x) => x.public)) expect(r.public?.trim().length).toBeGreaterThan(10);
  });

  it('[app][auth] rejects every non-public route without a token with 401', async () => {
    expect(await unprotected(t, t.routes)).toEqual([]);
  });
});

describe('[app] login required: tokens, unknown routes and the route table', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp({ features: [probeFeature] })));
  afterAll(() => t.close());

  it('[app][auth] the route-table check reaches routes that features add', async () => {
    const probeRoutes = t.routes.filter((r) => r.feature === 'probe');
    expect(probeRoutes.length).toBeGreaterThanOrEqual(5);
    expect(await unprotected(t, probeRoutes)).toEqual([]);
  });

  it('[app][auth] rejects missing, malformed, expired, forged and foreign tokens with 401', async () => {
    const valid = t.auth('test-user-a').Authorization;
    const [header, payload] = valid.slice('Bearer '.length).split('.');
    const unsigned = `Bearer ${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${payload}.`;
    const bad: Array<[string, Record<string, string>]> = [
      ['no header', {}],
      ['basic scheme', { Authorization: 'Basic dXNlcjpwYXNz' }],
      ['not a JWT', { Authorization: 'Bearer not-a-token' }],
      ['expired', t.auth('test-user-a', { ttlSeconds: -120 })],
      ['signed with an unknown key', t.auth('test-user-a', { foreignKey: true })],
      ['another audience', t.auth('test-user-a', { audience: 'another-api' })],
      ['another issuer', t.auth('test-user-a', { issuer: 'https://evil.example' })],
      ['alg none', { Authorization: unsigned }],
      ['tampered payload', { Authorization: `Bearer ${header}.${payload}x.${valid.split('.')[2]}` }],
      ['no user id claim', t.auth('test-user-a', { claims: { oid: undefined } })],
    ];
    for (const [name, headers] of bad) {
      const res = await t.http().get('/v1/probe').set(headers);
      expect({ name, status: res.status, code: res.body.error?.code }).toEqual({
        name,
        status: 401,
        code: 'unauthenticated',
      });
    }
    const viaQuery = await t.http().get(`/v1/probe?access_token=${valid.slice('Bearer '.length)}`);
    expect(viaQuery.status).toBe(401); // tokens are read from the Authorization header only
    await t.http().get('/v1/probe').set(t.auth('test-user-a')).expect(200);
  });

  it('[app][auth] answers unknown routes with 401 without a valid token, and 404 with one (decided 2026-12-09)', async () => {
    const anonymous: Array<[string, () => Promise<{ status: number; body: { error?: { code?: string } } }>]> = [
      ['GET unknown', () => t.http().get('/v1/no-such-route')],
      ['POST unknown', () => t.http().post('/v1/no-such-route').send({})],
      ['wrong method on a public route', () => t.http().delete('/v1/health')],
      ['outside the prefix', () => t.http().get('/no-prefix')],
      [
        'expired token',
        () =>
          t
            .http()
            .get('/v1/no-such-route')
            .set(t.auth('test-user-a', { ttlSeconds: -120 })),
      ],
      ['garbage token', () => t.http().get('/v1/no-such-route').set({ Authorization: 'Bearer not-a-token' })],
    ];
    for (const [name, call] of anonymous) {
      const res = await call();
      expect({ name, status: res.status, code: res.body.error?.code }).toEqual({
        name,
        status: 401,
        code: 'unauthenticated',
      });
    }
    const known = await t.http().get('/v1/no-such-route').set(t.auth('test-user-a')).expect(404);
    expect(known.body.error.code).toBe('not_found');
  });

  it('[app][auth] refuses to start with a route that has neither an action nor a public reason (A6)', async () => {
    await expect(createTestApp({ features: [leakyFeature] })).rejects.toThrow(
      /GET \/v1\/leaky \(leaky\): needs an action or a public reason/,
    );
  });

  it('[app][auth] refuses to start with an action that has no policy row (A6)', async () => {
    await expect(createTestApp({ features: [orphanFeature] })).rejects.toThrow(/"orphan.get" has no policy row/);
  });

  it('[app][auth] the running app holds only the routes of the route table (A6)', () => {
    expect(() => assertOnlyTableRoutes(t.app, t.routes)).not.toThrow();
    const other = express();
    other.get('/v1/added-by-hand', ok);
    expect(() => assertOnlyTableRoutes(other, t.routes)).toThrow(/GET \/v1\/added-by-hand/);
  });
});

describe('[app] machine callers (decided 2026-12-14)', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp({ features: [billingFeature], machineCallers: [billingWebhook()] })));
  afterAll(() => t.close());

  const send = (body: string, headers: Record<string, string>) =>
    t
      .http()
      .post('/v1/billing/events')
      .set({ 'content-type': 'application/json', ...headers })
      .send(body);

  it('[app][auth] a webhook is accepted only with a valid signature over the exact body, as a system actor', async () => {
    const body = JSON.stringify({ event: 'paid', extra: 'vendor field' });
    const res = await send(body, { 'x-signature': signBody(body) }).expect(200);
    expect(res.body).toEqual({ received: 'paid', by: 'system:billing-webhook', grant: 'any' });
  });

  it('[app][auth] a webhook without a valid signature gets 401, a user token does not help', async () => {
    const body = JSON.stringify({ event: 'paid' });
    const attempts: Record<string, string>[] = [
      {},
      { 'x-signature': signBody('{"event":"refund"}') },
      t.auth('test-admin'),
    ];
    for (const headers of attempts) {
      const res = await send(body, headers);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthenticated');
    }
  });

  it('[app][auth] refuses to start when a route names a machine caller that is not registered', async () => {
    await expect(createTestApp({ features: [billingFeature] })).rejects.toThrow(
      /machine caller "billing-webhook" is not registered/,
    );
  });
});
