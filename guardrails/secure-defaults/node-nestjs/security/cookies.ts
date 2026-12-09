// Cookie flags. The template authenticates with bearer tokens and sets no cookies; any cookie a
// project adds must use these options (httpOnly, secure, sameSite strict).

import type { CookieOptions } from 'express';

export const SECURE_COOKIE: Readonly<CookieOptions> = Object.freeze({
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
});

/** Secure options with a lifetime. Flags cannot be weakened here; that needs an exception. */
export function secureCookie(maxAgeMs: number): CookieOptions {
  return { ...SECURE_COOKIE, maxAge: maxAgeMs };
}
