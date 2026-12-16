// localDevAuth: signs in as a seeded test user through the fake issuer (test-auth/).
// LOCAL DEVELOPMENT AND TESTS ONLY: there is no password, anyone can pick any user. The app refuses
// to start with it in a production build (assertAuthClientAllowed). Tokens are kept in memory only.

import { z } from 'zod';
import { type AuthClient, type AuthUser, listeners } from './auth-client';

export const LOCAL_TEST_USERS = ['test-user-a', 'test-user-b', 'test-admin'] as const;

const TokenResponse = z.object({ access_token: z.string().min(1) });
const Claims = z.object({
  oid: z.string().optional(),
  sub: z.string().optional(),
  name: z.string().optional(),
  preferred_username: z.string().optional(),
  roles: z.array(z.string()).default([]),
});

/** Reads the claims for DISPLAY only. The API verifies the signature on every call. */
function userFrom(token: string): AuthUser {
  const part = token.split('.')[1] ?? '';
  const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
  const claims = Claims.parse(JSON.parse(json));
  const id = claims.oid ?? claims.sub ?? '';
  return { id, name: claims.name ?? claims.preferred_username ?? id, roles: claims.roles };
}

export interface LocalDevAuthOptions {
  readonly issuerUrl: string;
  readonly fetchFn?: typeof fetch;
}

async function requestToken(issuerUrl: string, user: string, fetchFn: typeof fetch): Promise<string> {
  const res = await fetchFn(`${issuerUrl}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: user }).toString(),
    credentials: 'omit',
  });
  const parsed = TokenResponse.safeParse(res.ok ? await res.json() : undefined);
  if (!parsed.success) throw new Error('Local sign-in failed: the test login service refused the request.');
  return parsed.data.access_token;
}

export function localDevAuth({ issuerUrl, fetchFn = fetch }: LocalDevAuthOptions): AuthClient {
  let session: { token: string; user: AuthUser } | undefined;
  const subscribers = listeners();
  return {
    localOnly: true,
    async signIn(options) {
      const token = await requestToken(issuerUrl, options?.user ?? LOCAL_TEST_USERS[0], fetchFn);
      session = { token, user: userFrom(token) };
      subscribers.notify();
    },
    async signOut() {
      session = undefined;
      subscribers.notify();
    },
    currentUser: () => session?.user,
    accessToken: async () => session?.token,
    subscribe: (listener) => subscribers.add(listener),
  };
}
