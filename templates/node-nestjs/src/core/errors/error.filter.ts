// The ONE global error handler (guidelines/ERROR-HANDLING.md). Every error leaves the app as
//   { "error": { "code", "message", "errorId", "details"? } }
// with a generic message. Stack traces, exception text and internals are logged, never returned.
// An unknown route answers 401 to callers without a valid login and 404 to logged-in callers, so the
// route table is hidden from anonymous callers (decided 2026-12-09).

import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { AppLogger } from '../logging/logger';
import {
  AppError,
  ForbiddenError,
  INTERNAL_ERROR,
  NotFoundError,
  PayloadTooLargeError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from './errors';

export interface ErrorBody {
  error: { code: string; message: string; errorId: string; details?: Record<string, unknown> };
}

// Framework errors (unknown route, body too large, throttling, bad JSON) mapped to typed errors.
function fromHttpException(exception: HttpException): AppError | undefined {
  switch (exception.getStatus()) {
    case HttpStatus.NOT_FOUND:
      return new NotFoundError();
    case HttpStatus.PAYLOAD_TOO_LARGE:
      return new PayloadTooLargeError();
    case HttpStatus.TOO_MANY_REQUESTS:
      return new RateLimitedError();
    case HttpStatus.BAD_REQUEST:
      return new ValidationError();
    case HttpStatus.UNAUTHORIZED:
      return new UnauthenticatedError();
    case HttpStatus.FORBIDDEN:
      return new ForbiddenError();
    default:
      return undefined;
  }
}

// Express body-parser errors carry a status/type instead of being HttpExceptions.
function fromBodyParser(exception: unknown): AppError | undefined {
  const e = exception as { type?: string; status?: number };
  if (e?.type === 'entity.too.large' || e?.status === 413) return new PayloadTooLargeError();
  if (e?.type === 'entity.parse.failed') return new ValidationError();
  return undefined;
}

export function toAppError(exception: unknown): AppError | undefined {
  if (exception instanceof AppError) return exception;
  if (exception instanceof HttpException) return fromHttpException(exception);
  return fromBodyParser(exception);
}

export interface ErrorFilterOptions {
  /** True when the request carries a valid login. Used to answer unknown routes (401 or 404). */
  hasValidLogin?: (request: Request) => Promise<boolean>;
}

// Nest's router throws NotFoundException for an unknown path or method, before any guard runs.
// The app itself throws NotFoundError (an AppError), never NotFoundException (lint bans it in features).
const isUnknownRoute = (exception: unknown) => exception instanceof NotFoundException;

@Catch()
export class GlobalErrorFilter implements ExceptionFilter {
  private readonly logger: AppLogger;

  constructor(
    logger: AppLogger,
    private readonly options: ErrorFilterOptions = {},
  ) {
    this.logger = logger.child('errors');
  }

  catch(exception: unknown, host: ArgumentsHost): void | Promise<void> {
    const http = host.switchToHttp();
    return this.handle(exception, http.getRequest<Request>(), http.getResponse<Response>());
  }

  /** The same handling for errors that never reach Nest (see installFallbacks). */
  handle(exception: unknown, request: Request, response: Response): void | Promise<void> {
    const { hasValidLogin } = this.options;
    if (hasValidLogin && isUnknownRoute(exception)) {
      return hasValidLogin(request).then(
        (loggedIn) => this.send(response, loggedIn ? new NotFoundError() : new UnauthenticatedError()),
        () => this.send(response, new UnauthenticatedError()),
      );
    }
    this.send(response, exception);
  }

  private send(response: Response, exception: unknown): void {
    const errorId = randomUUID();
    const known = toAppError(exception);
    if (known) {
      this.logger.info('request refused', { errorId, code: known.code, status: known.status });
      response.status(known.status).json(this.body(known.code, known.message, errorId, known.details));
      return;
    }
    const err = exception instanceof Error ? exception : new Error('non-error thrown');
    this.logger.error('unexpected error', { errorId, name: err.name, message: err.message, stack: err.stack });
    response.status(INTERNAL_ERROR.status).json(this.body(INTERNAL_ERROR.code, INTERNAL_ERROR.message, errorId));
  }

  private body(code: string, message: string, errorId: string, details?: Record<string, unknown>): ErrorBody {
    return { error: { code, message, errorId, ...(details ? { details } : {}) } };
  }
}

/**
 * Nest's own 404 and error handlers only cover the global prefix (/v1). Anything outside it, and any
 * error a middleware passes on there, would get Express's default page (HTML, with a stack trace
 * outside production). Install these AFTER app.init(), so they run only when nothing else answered.
 */
export function installFallbacks(app: NestExpressApplication, filter: GlobalErrorFilter): void {
  app.use((_request: Request, _response: Response, next: NextFunction) => next(new NotFoundException()));
  app.use((exception: unknown, request: Request, response: Response, next: NextFunction) => {
    if (response.headersSent) return next(exception); // too late for a JSON body; Express closes the connection
    void filter.handle(exception, request, response);
  });
}
