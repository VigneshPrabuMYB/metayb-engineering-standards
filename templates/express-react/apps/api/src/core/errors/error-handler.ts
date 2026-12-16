// The ONE error handler (guidelines/ERROR-HANDLING.md). Every error leaves the app as
//   { "error": { "code", "message", "errorId", "details"? } }
// with a generic message. Stack traces, exception text and internals are logged, never returned.
// An unknown route answers 401 to callers without a valid login and 404 to logged-in callers, so the
// route table is hidden from anonymous callers (decided 2026-12-09).

import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Logger } from '../logging/logger.js';
import {
  AppError,
  type ErrorDetails,
  INTERNAL_ERROR,
  NotFoundError,
  PayloadTooLargeError,
  UnauthenticatedError,
  ValidationError,
} from './errors.js';

export interface ErrorBody {
  error: { code: string; message: string; errorId: string; details?: ErrorDetails };
}

/** Passed on by the catch-all after the router: no route matched the method and path. */
export class RouteNotFound extends Error {
  constructor() {
    super('No route matched');
    this.name = 'RouteNotFound';
  }
}

// body-parser errors (too large, bad JSON, bad encoding) carry an HTTP status and a type.
function fromBodyParser(error: unknown): AppError | undefined {
  const e = error as { type?: unknown; status?: unknown } | null;
  if (typeof e !== 'object' || e === null || typeof e.type !== 'string' || typeof e.status !== 'number')
    return undefined;
  if (e.status === 413) return new PayloadTooLargeError();
  if (e.status >= 400 && e.status < 500) return new ValidationError();
  return undefined;
}

export function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  if (error instanceof RouteNotFound) return new NotFoundError();
  return fromBodyParser(error);
}

export interface ErrorHandlerOptions {
  /** True when the Authorization header holds a valid login. Used to answer unknown routes (401 or 404). */
  hasValidLogin?: (authorization: string | undefined) => Promise<boolean>;
}

const body = (code: string, message: string, errorId: string, details?: ErrorDetails): ErrorBody => ({
  error: { code, message, errorId, ...(details ? { details } : {}) },
});

/** Express error middleware. Mount it last, after the catch-all that passes RouteNotFound. */
export function errorHandler(logger: Logger, options: ErrorHandlerOptions = {}) {
  const log = logger.child('errors');

  const send = (res: Response, error: unknown): void => {
    const errorId = randomUUID();
    const known = toAppError(error);
    if (known) {
      log.info('request refused', { errorId, code: known.code, status: known.status });
      res.status(known.status).json(body(known.code, known.message, errorId, known.details));
      return;
    }
    const err = error instanceof Error ? error : new Error('non-error thrown');
    log.error('unexpected error', { errorId, name: err.name, message: err.message, stack: err.stack });
    res.status(INTERNAL_ERROR.status).json(body(INTERNAL_ERROR.code, INTERNAL_ERROR.message, errorId));
  };

  return async (error: unknown, req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (res.headersSent) return next(error); // too late for a JSON body; Express closes the connection
    if (error instanceof RouteNotFound && options.hasValidLogin) {
      const loggedIn = await options.hasValidLogin(req.headers.authorization).catch(() => false);
      return send(res, loggedIn ? new NotFoundError() : new UnauthenticatedError());
    }
    send(res, error);
  };
}
