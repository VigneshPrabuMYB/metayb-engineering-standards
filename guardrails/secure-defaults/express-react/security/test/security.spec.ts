import { describe, expect, it } from 'vitest';
import type { Request, Response } from 'express';
import { SECURE_COOKIE, secureCookie } from '../cookies.js';
import { corsOptions } from '../cors.js';
import { isCsrfSafe } from '../csrf.js';
import { noStore } from '../headers.js';

const req = (method: string, headers: Record<string, string>) =>
  ({ method, header: (name: string) => headers[name.toLowerCase()] }) as unknown as Request;

describe('CSRF origin check', () => {
  const allowed = ['https://app.example'];

  it('lets safe methods and cookie-less (bearer) requests through', () => {
    expect(isCsrfSafe(req('GET', { cookie: 'sid=1' }), allowed)).toBe(true);
    expect(isCsrfSafe(req('POST', { authorization: 'Bearer x' }), allowed)).toBe(true);
  });

  it('requires an allowed Origin (or Referer) on a state-changing request with cookies', () => {
    expect(isCsrfSafe(req('POST', { cookie: 'sid=1', origin: 'https://app.example' }), allowed)).toBe(true);
    expect(isCsrfSafe(req('DELETE', { cookie: 'sid=1', referer: 'https://app.example/page' }), allowed)).toBe(true);
    expect(isCsrfSafe(req('POST', { cookie: 'sid=1', origin: 'https://evil.example' }), allowed)).toBe(false);
    expect(isCsrfSafe(req('PATCH', { cookie: 'sid=1' }), allowed)).toBe(false);
    expect(isCsrfSafe(req('POST', { cookie: 'sid=1', referer: '::not a url' }), allowed)).toBe(false);
  });
});

describe('CORS allowlist', () => {
  const decide = (allowed: string[], origin?: string) =>
    new Promise<unknown>((resolve) => {
      const fn = corsOptions(allowed).origin as (
        o: string | undefined,
        cb: (e: Error | null, ok?: unknown) => void,
      ) => void;
      fn(origin, (_e, ok) => resolve(ok));
    });

  it('allows only listed origins and never credentials', async () => {
    expect(await decide(['https://app.example'], 'https://app.example')).toBe(true);
    expect(await decide(['https://app.example'], 'https://evil.example')).toBe(false);
    expect(await decide([], 'https://app.example')).toBe(false);
    expect(corsOptions([]).credentials).toBe(false);
  });
});

describe('cookies and caching', () => {
  it('cookie flags are httpOnly, secure, sameSite strict', () => {
    expect(SECURE_COOKIE).toEqual({ httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
    expect(secureCookie(1000)).toEqual({ ...SECURE_COOKIE, maxAge: 1000 });
    expect(Object.isFrozen(SECURE_COOKIE)).toBe(true);
  });

  it('API responses are never cached', () => {
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as unknown as Response;
    let called = false;
    noStore({} as Request, res, () => (called = true));
    expect(headers).toEqual({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
    expect(called).toBe(true);
  });
});
