// CSRF, where relevant: a state-changing request that carries cookies must come from an allowed
// origin. Bearer-token requests without cookies cannot be forged cross-site and pass.

import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError } from '../errors/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(req: Request): string | undefined {
  const origin = req.header('origin');
  if (origin) return origin;
  const referer = req.header('referer');
  if (!referer) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

export function isCsrfSafe(req: Request, allowedOrigins: readonly string[]): boolean {
  if (SAFE_METHODS.has(req.method)) return true;
  if (!req.header('cookie')) return true;
  const origin = originOf(req);
  return origin !== undefined && allowedOrigins.includes(origin);
}

export function csrfOriginCheck(allowedOrigins: readonly string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    next(isCsrfSafe(req, allowedOrigins) ? undefined : new ForbiddenError());
  };
}
