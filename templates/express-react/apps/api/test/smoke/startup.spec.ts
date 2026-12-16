// Smoke test of the whole request chain on the real app: secure defaults, login, policy, errors.
// The tagged app-level boundary tests ([app][auth|limits|errors|abuse]) are in test/app/.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { probeFeature, thingsFeature } from '../setup/probe.js';
import { createTestApp, type TestApp } from '../setup/test-app.js';

describe('startup and request chain', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp({ features: [probeFeature] })));
  afterAll(() => t.close());

  it('serves the public health check with the security headers', async () => {
    const res = await t.http().get('/v1/health').expect(200, { status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['strict-transport-security']).toContain('max-age=31536000');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('requires login (401) and refuses bad tokens', async () => {
    await t.http().get('/v1/probe').expect(401);
    await t
      .http()
      .get('/v1/probe')
      .set(t.auth('test-user-a', { ttlSeconds: -120 }))
      .expect(401);
    await t
      .http()
      .get('/v1/probe')
      .set(t.auth('test-user-a', { foreignKey: true }))
      .expect(401);
  });

  it('applies the policy: grant per role, 403 for a role without a row entry', async () => {
    await t.http().get('/v1/probe').set(t.auth('test-user-a')).expect(200, { grant: 'own' });
    await t.http().get('/v1/probe').set(t.auth('test-admin')).expect(200, { grant: 'any' });
    await t.http().get('/v1/probe/admin').set(t.auth('test-user-a')).expect(403);
    await t.http().get('/v1/probe/admin').set(t.auth('test-admin')).expect(200);
  });

  it('answers every error in the standard shape', async () => {
    const res = await t.http().get('/v1/no-such-route').set(t.auth('test-user-a')).expect(404);
    expect(res.body).toEqual({
      error: { code: 'not_found', message: expect.any(String), errorId: expect.any(String) },
    });
    const unauth = await t.http().get('/v1/probe').expect(401);
    expect(unauth.body.error.code).toBe('unauthenticated');
  });

  it('validates input and rejects unknown fields, oversized and malformed bodies', async () => {
    await t.http().post('/v1/probe').set(t.auth('test-user-a')).send({ text: 'hi' }).expect(201, { length: 2 });
    const unknown = await t
      .http()
      .post('/v1/probe')
      .set(t.auth('test-user-a'))
      .send({ text: 'hi', ownerId: 'x' })
      .expect(400);
    expect(unknown.body.error.details).toEqual([{ field: 'ownerId', issue: 'unrecognized_keys' }]);
    const big = await t
      .http()
      .post('/v1/probe')
      .set(t.auth('test-user-a'))
      .send({ text: 'x'.repeat(200_000) })
      .expect(413);
    expect(big.body.error.code).toBe('payload_too_large');
    const bad = await t
      .http()
      .post('/v1/probe')
      .set(t.auth('test-user-a'))
      .set('content-type', 'application/json')
      .send('{"text":')
      .expect(400);
    expect(bad.body.error.code).toBe('invalid_request');
  });
});

describe('route options', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp({ features: [probeFeature] })));
  afterAll(() => t.close());

  it('passes a declared header to the handler, validated (decided 2026-12-14)', async () => {
    const key = '00000000-0000-4000-8000-0000000000ff';
    await t.http().post('/v1/probe/once').set(t.auth('test-user-a')).set('Idempotency-Key', key).expect(201, { key });
    const missing = await t.http().post('/v1/probe/once').set(t.auth('test-user-a')).expect(400);
    expect(missing.body.error.details).toEqual([{ field: 'headers.idempotency-key', issue: 'invalid_type' }]);
  });

  it('answers 204 when a handler returns nothing', async () => {
    const t2 = await createTestApp({ features: [thingsFeature] });
    try {
      await t2.http().delete('/v1/things/thing-a1').set(t2.auth('test-user-a')).expect(204);
    } finally {
      await t2.close();
    }
  });
});
