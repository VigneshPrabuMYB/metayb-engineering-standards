// [app][abuse] Responses never tell a caller whether something they may not see exists
// (AUTHORIZATION.md rule 4: "not found" and "not yours" are identical).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Response } from 'supertest';
import { THING_OF_USER_A, thingsFeature } from '../setup/probe.js';
import { createTestApp, type TestApp } from '../setup/test-app.js';

const MISSING = 'thing-does-not-exist';
// Headers that differ on every response by design.
const VOLATILE = new Set(['date', 'x-request-id', 'etag', 'connection', 'keep-alive']);

/** What a caller can observe, minus values that change on every response. */
function observable(res: Response) {
  const { errorId, ...error } = res.body?.error ?? {};
  return {
    status: res.status,
    body: { ...res.body, error: { ...error, errorId: typeof errorId } },
    headers: Object.fromEntries(
      Object.entries(res.headers)
        .filter(([name]) => !VOLATILE.has(name))
        .sort(([a], [b]) => a.localeCompare(b)),
    ),
  };
}

describe('[app] no existence leaks', () => {
  let t: TestApp;
  beforeAll(async () => (t = await createTestApp({ features: [thingsFeature] })));
  afterAll(() => t.close());

  it("[app][abuse] reading another user's record looks exactly like reading one that does not exist", async () => {
    await t.http().get(`/v1/things/${THING_OF_USER_A}`).set(t.auth('test-user-a')).expect(200); // it exists
    const notYours = await t.http().get(`/v1/things/${THING_OF_USER_A}`).set(t.auth('test-user-b'));
    const notFound = await t.http().get(`/v1/things/${MISSING}`).set(t.auth('test-user-b'));
    expect(notYours.status).toBe(404);
    expect(observable(notYours)).toEqual(observable(notFound));
  });

  it("[app][abuse] changing another user's record looks exactly like changing one that does not exist", async () => {
    await t.http().delete(`/v1/things/${THING_OF_USER_A}`).set(t.auth('test-user-a')).expect(204);
    const notYours = await t.http().delete(`/v1/things/${THING_OF_USER_A}`).set(t.auth('test-user-b'));
    const notFound = await t.http().delete(`/v1/things/${MISSING}`).set(t.auth('test-user-b'));
    expect(notYours.status).toBe(404);
    expect(observable(notYours)).toEqual(observable(notFound));
  });

  it('[app][abuse] without login, a real route and a made-up one look the same', async () => {
    const real = await t.http().get(`/v1/things/${THING_OF_USER_A}`);
    const madeUp = await t.http().get(`/v1/thingz/${THING_OF_USER_A}`);
    expect(real.status).toBe(401);
    expect(observable(real)).toEqual(observable(madeUp));
  });
});
