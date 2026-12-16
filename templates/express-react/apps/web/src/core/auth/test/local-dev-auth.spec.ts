import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertAuthClientAllowed } from '../auth-client';
import { localDevAuth } from '../local-dev-auth';

// A token shaped like the fake issuer's: only the payload matters here (the API verifies signatures).
const b64 = (value: object) => btoa(JSON.stringify(value)).replaceAll('=', '').replace(/\+/g, '-').replace(/\//g, '_');
const OID = '00000000-0000-4000-8000-0000000000a1';
const TOKEN = `${b64({ alg: 'RS256' })}.${b64({ oid: OID, sub: 'sub-a', roles: ['user'], name: 'Test User A' })}.sig`;

function issuerReturning(status: number, body: unknown) {
  return vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
  );
}

describe('localDevAuth (local development and tests only)', () => {
  let setItem: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    setItem = vi.spyOn(Storage.prototype, 'setItem');
  });
  afterEach(() => {
    document.cookie = '';
  });

  it('signs in as a seeded user through the fake issuer and keeps the token in memory only', async () => {
    const fetchFn = issuerReturning(200, { access_token: TOKEN, token_type: 'Bearer', expires_in: 900 });
    const auth = localDevAuth({ issuerUrl: 'http://localhost:4010', fetchFn });
    await auth.signIn({ user: 'test-user-a' });
    expect(fetchFn).toHaveBeenCalledWith('http://localhost:4010/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'username=test-user-a',
      credentials: 'omit',
    });
    expect(await auth.accessToken()).toBe(TOKEN);
    expect(auth.currentUser()).toEqual({ id: OID, name: 'Test User A', roles: ['user'] });
    expect(setItem).not.toHaveBeenCalled();
    expect(document.cookie).toBe('');
  });

  it('signs in as test-user-a when no user is named', async () => {
    const fetchFn = issuerReturning(200, { access_token: TOKEN });
    await localDevAuth({ issuerUrl: 'http://localhost:4010', fetchFn }).signIn();
    expect(fetchFn.mock.calls[0]?.[1]).toMatchObject({ body: 'username=test-user-a' });
  });

  it('tells subscribers when the user signs in and out; sign-out forgets the token', async () => {
    const auth = localDevAuth({
      issuerUrl: 'http://localhost:4010',
      fetchFn: issuerReturning(200, { access_token: TOKEN }),
    });
    const listener = vi.fn();
    const unsubscribe = auth.subscribe(listener);
    await auth.signIn();
    await auth.signOut();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(auth.currentUser()).toBeUndefined();
    expect(await auth.accessToken()).toBeUndefined();
    unsubscribe();
    await auth.signIn();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('fails sign-in without keeping anything when the issuer refuses or answers nonsense', async () => {
    for (const fetchFn of [issuerReturning(400, { error: 'invalid_request' }), issuerReturning(200, { nope: true })]) {
      const auth = localDevAuth({ issuerUrl: 'http://localhost:4010', fetchFn });
      await expect(auth.signIn()).rejects.toThrow(/sign-in failed/i);
      expect(auth.currentUser()).toBeUndefined();
    }
  });

  it('is marked local-only', () => {
    expect(localDevAuth({ issuerUrl: 'http://localhost:4010' }).localOnly).toBe(true);
  });
});

describe('assertAuthClientAllowed', () => {
  it('refuses a local-only sign-in in a production build', () => {
    const local = localDevAuth({ issuerUrl: 'http://localhost:4010' });
    expect(() => assertAuthClientAllowed(local, { isProduction: true })).toThrow(/local-only sign-in/i);
    expect(() => assertAuthClientAllowed(local, { isProduction: false })).not.toThrow();
  });
});
