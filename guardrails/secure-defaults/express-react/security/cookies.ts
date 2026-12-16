// Cookie flags. The template authenticates with bearer tokens and sets no cookies; any cookie a
// project adds must use these options (httpOnly, secure, sameSite strict).

import type { CookieOptions } from 'express';

export const SECURE_COOKIE: Readonly<CookieOptions> = Object.freeze({
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
});

/**
 * For a project that uses server sessions instead of bearer tokens (security area 02, decided
 * 2026-12-14): the session cookie only is Lax, so it survives the sign-in redirect back from the
 * identity provider. The Origin check in csrf.ts stays on for every state-changing request.
 */
export const SESSION_COOKIE: Readonly<CookieOptions> = Object.freeze({ ...SECURE_COOKIE, sameSite: 'lax' });

/** Secure options with a lifetime. Flags cannot be weakened here; that needs an exception. */
export function secureCookie(maxAgeMs: number): CookieOptions {
  return { ...SECURE_COOKIE, maxAge: maxAgeMs };
}
