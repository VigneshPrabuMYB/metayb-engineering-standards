// Rate limits (decided 2026-12-09).
//   Global: RATE_LIMIT_PER_MINUTE per client IP, as Express middleware that runs BEFORE routing, so it
//           counts every request: anonymous, unknown routes and refused logins included.
//   Per route: the route option rateLimit: { limit, perSeconds } for a stricter limit on one route,
//           e.g. login, on top of the global one (src/core/routing).
// Counters are in memory, per app instance. With several instances behind a load balancer, each
// counts on its own; a shared limit belongs in the gateway (DevOps) or a shared store.

import type { NextFunction, Request, Response } from 'express';
import { RateLimitedError } from '../errors/errors.js';

export type HitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/** Fixed-window counter per client key. */
export class FixedWindowLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  private nextSweep = 0;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {
    if (!(limit >= 1) || !(windowMs >= 1)) throw new RangeError('limit and windowMs must be at least 1');
  }

  get size(): number {
    return this.windows.size;
  }

  hit(key: string, now: number): HitResult {
    this.sweep(now);
    let window = this.windows.get(key);
    if (!window || now >= window.resetAt) {
      window = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(key, window);
    }
    window.count++;
    if (window.count <= this.limit) return { allowed: true };
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - now) / 1000)) };
  }

  // Drops ended windows at most once per window, so memory stays bounded by the clients of one window.
  private sweep(now: number): void {
    if (now < this.nextSweep) return;
    for (const [key, window] of this.windows) if (now >= window.resetAt) this.windows.delete(key);
    this.nextSweep = now + this.windowMs;
  }
}

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  now?: () => number;
}

/** Global limit per client IP. Uses req.ip, which honours TRUST_PROXY_HOPS (forged X-Forwarded-For is ignored by default). */
export function rateLimitMiddleware({ limit, windowMs, now = Date.now }: RateLimitOptions) {
  const limiter = new FixedWindowLimiter(limit, windowMs);
  return (req: Request, res: Response, next: NextFunction): void => {
    next(checkLimit(limiter, req, res, now()));
  };
}

/** The client key of a request: its IP (TRUST_PROXY_HOPS decides how X-Forwarded-For is read). */
export function clientKey(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

/** Counts one hit; returns the error to pass on (with Retry-After set), or undefined when allowed. */
export function checkLimit(
  limiter: FixedWindowLimiter,
  req: Request,
  res: Response,
  now: number,
): RateLimitedError | undefined {
  const result = limiter.hit(clientKey(req), now);
  if (result.allowed) return undefined;
  res.setHeader('Retry-After', String(result.retryAfterSeconds));
  return new RateLimitedError();
}
