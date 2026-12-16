import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { RateLimitedError } from '../../errors/errors.js';
import { FixedWindowLimiter, rateLimitMiddleware } from '../rate-limit.js';

describe('FixedWindowLimiter', () => {
  it('allows `limit` hits per client per window, then refuses with the seconds left', () => {
    const limiter = new FixedWindowLimiter(2, 60_000);
    expect(limiter.hit('a', 0)).toEqual({ allowed: true });
    expect(limiter.hit('a', 1_000)).toEqual({ allowed: true });
    expect(limiter.hit('a', 1_500)).toEqual({ allowed: false, retryAfterSeconds: 59 });
    expect(limiter.hit('b', 1_500)).toEqual({ allowed: true });
    expect(limiter.hit('a', 59_999)).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(limiter.hit('a', 60_000)).toEqual({ allowed: true });
  });

  it('forgets clients whose window has ended, so memory stays bounded', () => {
    const limiter = new FixedWindowLimiter(1, 1_000);
    for (let i = 0; i < 100; i++) limiter.hit(`client-${i}`, 0);
    expect(limiter.size).toBe(100);
    limiter.hit('late', 5_000);
    expect(limiter.size).toBe(1);
  });

  it('refuses a limit below 1 or a window below 1 ms', () => {
    expect(() => new FixedWindowLimiter(0, 1_000)).toThrow(RangeError);
    expect(() => new FixedWindowLimiter(1, 0)).toThrow(RangeError);
  });
});

describe('rateLimitMiddleware', () => {
  function call(middleware: ReturnType<typeof rateLimitMiddleware>, ip: string | undefined) {
    const headers: Record<string, string> = {};
    const res = { setHeader: (name: string, value: string) => (headers[name] = value) } as unknown as Response;
    let passed: unknown = 'not called';
    middleware({ ip, socket: { remoteAddress: '10.0.0.9' } } as unknown as Request, res, ((err?: unknown) => {
      passed = err;
    }) as NextFunction);
    return { headers, passed };
  }

  it('lets requests through, then passes a RateLimitedError with Retry-After to the error handler', () => {
    let now = 0;
    const middleware = rateLimitMiddleware({ limit: 1, windowMs: 60_000, now: () => now });
    expect(call(middleware, '203.0.113.1').passed).toBeUndefined();
    now = 30_000;
    const refused = call(middleware, '203.0.113.1');
    expect(refused.passed).toBeInstanceOf(RateLimitedError);
    expect(refused.headers['Retry-After']).toBe('30');
    expect(call(middleware, '203.0.113.2').passed).toBeUndefined();
  });

  it('falls back to the socket address when Express has no client IP', () => {
    const middleware = rateLimitMiddleware({ limit: 1, windowMs: 60_000, now: () => 0 });
    expect(call(middleware, undefined).passed).toBeUndefined();
    expect(call(middleware, undefined).passed).toBeInstanceOf(RateLimitedError);
  });
});
