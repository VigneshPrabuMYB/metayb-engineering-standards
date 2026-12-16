// [app][errors] Every error leaves the app in one shape with a generic message (ERROR-HANDLING.md).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Response } from 'supertest';
import { FAKE_PASSWORD, LEAKY_MESSAGE, probeFeature } from '../setup/probe.js';
import { createTestApp, type TestApp } from '../setup/test-app.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INTERNALS = [
  /postgres:\/\//,
  /\/srv\//,
  /\bat \S+:\d+/,
  /stack/i,
  /Cannot (GET|POST)/,
  /Unexpected token|JSON at position/,
];

function expectStandardError(res: Response, status: number, code: string): void {
  expect(res.status).toBe(status);
  expect(res.headers['content-type']).toMatch(/^application\/json/);
  expect(Object.keys(res.body)).toEqual(['error']);
  expect(res.body.error.code).toBe(code);
  expect(typeof res.body.error.message).toBe('string');
  expect(res.body.error.errorId).toMatch(UUID);
  for (const key of Object.keys(res.body.error)) expect(['code', 'message', 'errorId', 'details']).toContain(key);
  expect(res.text).not.toContain(LEAKY_MESSAGE);
  expect(res.text).not.toContain(FAKE_PASSWORD);
  for (const pattern of INTERNALS) expect(res.text).not.toMatch(pattern);
}

describe('[app] error format', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp({ features: [probeFeature] })));
  afterAll(() => t.close());

  it('[app][errors] unexpected errors return 500 with a generic message and no internals', async () => {
    const res = await t.http().get('/v1/probe/boom').set(t.auth('test-user-a'));
    expectStandardError(res, 500, 'internal_error');
    expect(res.body.error.message).toBe('Something went wrong.');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('[app][errors] typed errors keep their status and code, never their cause', async () => {
    const user = t.auth('test-user-a');
    const cases: Array<[string, number, string]> = [
      ['forbidden', 403, 'forbidden'],
      ['conflict', 409, 'already_exists'],
      ['rule', 422, 'limit_reached'],
      ['dependency', 503, 'dependency_unavailable'],
    ];
    for (const [kind, status, code] of cases) {
      expectStandardError(await t.http().get(`/v1/probe/fail/${kind}`).set(user), status, code);
    }
  });

  it('[app][errors] framework, parser and validation errors use the same shape and hide their text', async () => {
    const user = t.auth('test-user-a');
    expectStandardError(await t.http().get('/v1/no-such-route').set(user), 404, 'not_found');
    expectStandardError(await t.http().get('/v1/probe'), 401, 'unauthenticated');
    expectStandardError(await t.http().get('/v1/probe/admin').set(user), 403, 'forbidden');
    const malformed = await t
      .http()
      .post('/v1/probe')
      .set(user)
      .set('content-type', 'application/json')
      .send('{"text":');
    expectStandardError(malformed, 400, 'invalid_request');
    const invalid = await t.http().post('/v1/probe').set(user).send({ text: 42 });
    expectStandardError(invalid, 400, 'invalid_request');
    expect(invalid.body.error.details).toEqual([{ field: 'text', issue: 'invalid_type' }]);
    expectStandardError(
      await t
        .http()
        .post('/v1/probe')
        .set(user)
        .send({ text: 'x'.repeat(200_000) }),
      413,
      'payload_too_large',
    );
  });

  it("[app][errors] paths outside /v1 get the same JSON errors, never the framework's HTML page", async () => {
    expectStandardError(await t.http().get('/not-under-v1'), 401, 'unauthenticated');
    expectStandardError(await t.http().get('/not-under-v1').set(t.auth('test-user-a')), 404, 'not_found');
    const big = await t
      .http()
      .post('/not-under-v1')
      .send({ text: 'x'.repeat(200_000) });
    expectStandardError(big, 413, 'payload_too_large');
    const malformed = await t.http().post('/not-under-v1').set('content-type', 'application/json').send('{"text":');
    expectStandardError(malformed, 400, 'invalid_request');
  });

  it('[app][errors] every error gets its own error id', async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 5; i++)
      ids.add((await t.http().get('/v1/probe/boom').set(t.auth('test-user-a'))).body.error.errorId);
    expect(ids.size).toBe(5);
  });
});
