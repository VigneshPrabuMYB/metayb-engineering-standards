// [app][limits] The global rate limit and body size limits (src/core/security).

import { describe, expect, it } from 'vitest';
import { probeFeature } from '../setup/probe.js';
import { createTestApp, type TestApp, type TestAppOptions } from '../setup/test-app.js';

/** Each test gets its own app: rate-limit counters live in the app instance. */
async function withApp(options: TestAppOptions, run: (t: TestApp) => Promise<void>): Promise<void> {
  const t = await createTestApp({ features: [probeFeature], ...options });
  try {
    await run(t);
  } finally {
    await t.close();
  }
}

describe('[app] global limits', () => {
  it('[app][limits] allows RATE_LIMIT_PER_MINUTE requests per client, then 429 with Retry-After', () =>
    withApp({ env: { RATE_LIMIT_PER_MINUTE: '3' } }, async (t) => {
      for (let i = 0; i < 3; i++) await t.http().get('/v1/health').expect(200);
      const res = await t.http().get('/v1/health').expect(429);
      expect(res.body.error).toEqual({
        code: 'rate_limited',
        message: expect.any(String),
        errorId: expect.any(String),
      });
      expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
      expect(res.headers['x-content-type-options']).toBe('nosniff'); // refused responses keep the secure headers
      const outside = await t.http().get('/not-under-v1').expect(429); // outside the API prefix too
      expect(outside.body.error.code).toBe('rate_limited');
      expect(outside.text).not.toMatch(/at \S+:\d+|<pre>/);
    }));

  it('[app][limits] counts every request: anonymous, unknown routes and refused logins included', () =>
    withApp({ env: { RATE_LIMIT_PER_MINUTE: '3' } }, async (t) => {
      await t.http().get('/v1/no-such-route').expect(401);
      await t.http().get('/v1/probe').expect(401);
      await t
        .http()
        .get('/v1/probe')
        .set(t.auth('test-user-a', { foreignKey: true }))
        .expect(401);
      await t.http().get('/v1/probe').set(t.auth('test-user-a')).expect(429);
    }));

  it('[app][limits] a forged X-Forwarded-For does not buy a fresh allowance (TRUST_PROXY_HOPS=0)', () =>
    withApp({ env: { RATE_LIMIT_PER_MINUTE: '2', TRUST_PROXY_HOPS: '0' } }, async (t) => {
      await t.http().get('/v1/health').expect(200);
      await t.http().get('/v1/health').expect(200);
      await t.http().get('/v1/health').set('X-Forwarded-For', '203.0.113.7').expect(429);
    }));

  it('[app][limits] behind a trusted proxy, each client IP has its own allowance', () =>
    withApp({ env: { RATE_LIMIT_PER_MINUTE: '2', TRUST_PROXY_HOPS: '1' } }, async (t) => {
      const from = (ip: string) => t.http().get('/v1/health').set('X-Forwarded-For', ip);
      await from('203.0.113.1').expect(200);
      await from('203.0.113.1').expect(200);
      await from('203.0.113.1').expect(429);
      await from('203.0.113.2').expect(200);
    }));

  it('[app][limits] a route can set a stricter limit of its own (the rateLimit route option)', () =>
    withApp({}, async (t) => {
      const call = () => t.http().get('/v1/probe/limited').set(t.auth('test-user-a'));
      await call().expect(200);
      await call().expect(200);
      const res = await call().expect(429);
      expect(res.body.error.code).toBe('rate_limited');
      await t.http().get('/v1/probe').set(t.auth('test-user-a')).expect(200); // other routes unaffected
    }));

  it('[app][limits] rejects JSON and form bodies over BODY_LIMIT (default 100kb) with 413', () =>
    withApp({}, async (t) => {
      const user = t.auth('test-user-a');
      await t
        .http()
        .post('/v1/probe')
        .set(user)
        .send({ text: 'x'.repeat(90_000) })
        .expect(201);
      const json = await t
        .http()
        .post('/v1/probe')
        .set(user)
        .send({ text: 'x'.repeat(110_000) })
        .expect(413);
      expect(json.body.error.code).toBe('payload_too_large');
      await t
        .http()
        .post('/v1/probe')
        .set(user)
        .type('form')
        .send(`text=${'x'.repeat(110_000)}`)
        .expect(413);
    }));

  it('[app][limits] BODY_LIMIT is configurable', () =>
    withApp({ env: { BODY_LIMIT: '1kb' } }, async (t) => {
      await t
        .http()
        .post('/v1/probe')
        .set(t.auth('test-user-a'))
        .send({ text: 'x'.repeat(2_000) })
        .expect(413);
    }));
});
