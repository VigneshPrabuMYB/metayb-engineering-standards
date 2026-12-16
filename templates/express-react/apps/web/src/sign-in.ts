// THE PROJECT'S SIGN-IN CHOICE (security area 02). The template ships no sign-in method.
// Write one adapter that implements AuthClient for this project's method (single sign-on library,
// mobile/email OTP or password routes on the API, ...) and return it below. Keep tokens in memory only.
// localDevAuth (seeded test users from test-auth/) is for local development and tests only.

import { assertAuthClientAllowed, type AuthClient, localDevAuth, type WebConfig } from './core';

export function createAuthClient(config: WebConfig): AuthClient {
  if (config.localAuthUrl) {
    const client = localDevAuth({ issuerUrl: config.localAuthUrl });
    assertAuthClientAllowed(client, config);
    return client;
  }
  throw new Error(
    "No sign-in adapter: write this project's AuthClient adapter in apps/web/src/sign-in.ts (security area 02).",
  );
}
