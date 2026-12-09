// [app][auth] Login is required everywhere unless a route is on the public list (AUTHORIZATION.md).

import { Controller, Get, Module } from '@nestjs/common';
import { Action, RouteCheck, type RouteInfo } from '../../src/core';
import { API_PREFIX } from '../../src/app.setup';
import { ProbeModule } from '../setup/probe';
import { createTestApp, type TestApp } from '../setup/test-app';

// Every @Public() route in the app. Adding one fails this test until it is listed here, so each new
// public route is a visible change in the PR. Public routes return no private data.
const PUBLIC_ROUTES = ['GET /v1/health'];

const SAMPLE_PARAM = '00000000-0000-4000-8000-000000000000';
const urlOf = (r: RouteInfo) => `/${API_PREFIX}${r.path}`.replace(/:[A-Za-z0-9_]+/g, SAMPLE_PARAM);
const label = (r: RouteInfo) => `${r.method} /${API_PREFIX}${r.path}`;
const verb = (r: RouteInfo) => r.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Calls every non-public route without a token; returns the ones that did not answer 401. */
async function unprotected(t: TestApp, routes: RouteInfo[]): Promise<string[]> {
  const open: string[] = [];
  for (const route of routes.filter((r) => !r.isPublic)) {
    const res = await t.http()[verb(route)](urlOf(route));
    if (res.status !== 401 || res.body?.error?.code !== 'unauthenticated')
      open.push(`${label(route)} -> ${res.status}`);
  }
  return open;
}

@Controller('leaky')
class LeakyController {
  @Get()
  open() {
    return 'no login, no action';
  }
}
@Module({ controllers: [LeakyController] })
class LeakyModule {}

@Controller('orphan')
class OrphanController {
  @Get()
  @Action('orphan.get')
  get() {
    return 'action without a policy row';
  }
}
@Module({ controllers: [OrphanController] })
class OrphanModule {}

describe('[app] login required: the real app', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp()));
  afterAll(() => t.close());

  it('[app][auth] only the routes on the public list skip login', () => {
    const routes = t.app.get(RouteCheck).listRoutes();
    expect(
      routes
        .filter((r) => r.isPublic)
        .map(label)
        .sort(),
    ).toEqual([...PUBLIC_ROUTES].sort());
  });

  it('[app][auth] rejects every non-public route without a token with 401', async () => {
    expect(await unprotected(t, t.app.get(RouteCheck).listRoutes())).toEqual([]);
  });

  it('[app][auth] every non-public route has an action with a policy row', () => {
    expect(t.app.get(RouteCheck).problems()).toEqual([]);
  });
});

describe('[app] login required: tokens and unknown routes', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp({ imports: [ProbeModule] })));
  afterAll(() => t.close());

  it('[app][auth] the route-table check reaches routes that features add', async () => {
    const probeRoutes = t.app
      .get(RouteCheck)
      .listRoutes()
      .filter((r) => r.controller === 'ProbeController');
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
    const anonymous: Array<[string, Promise<{ status: number; body: { error?: { code?: string } } }>]> = [
      ['GET unknown', t.http().get('/v1/no-such-route')],
      ['POST unknown', t.http().post('/v1/no-such-route').send({})],
      ['wrong method on a public route', t.http().delete('/v1/health')],
      ['outside the prefix', t.http().get('/no-prefix')],
      [
        'expired token',
        t
          .http()
          .get('/v1/no-such-route')
          .set(t.auth('test-user-a', { ttlSeconds: -120 })),
      ],
      ['garbage token', t.http().get('/v1/no-such-route').set({ Authorization: 'Bearer not-a-token' })],
    ];
    for (const [name, request] of anonymous) {
      const res = await request;
      expect({ name, status: res.status, code: res.body.error?.code }).toEqual({
        name,
        status: 401,
        code: 'unauthenticated',
      });
    }
    const known = await t.http().get('/v1/no-such-route').set(t.auth('test-user-a')).expect(404);
    expect(known.body.error.code).toBe('not_found');
  });

  it('[app][auth] refuses to start with a route that has neither @Public() nor @Action() (decision A6)', async () => {
    await expect(createTestApp({ imports: [LeakyModule] })).rejects.toThrow(
      /Unprotected routes[\s\S]*LeakyController.open/,
    );
  });

  it('[app][auth] refuses to start with an action that has no policy row (decision A6)', async () => {
    await expect(createTestApp({ imports: [OrphanModule] })).rejects.toThrow(/"orphan.get" has no policy row/);
  });
});
