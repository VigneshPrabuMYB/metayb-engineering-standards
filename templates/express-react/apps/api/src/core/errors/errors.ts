// Typed errors (guidelines/ERROR-HANDLING.md). Features throw these; the global filter turns
// them into { error: { code, message, errorId, details } }. Messages are generic and safe to show.

/** Validation details (API-DESIGN.md): field names and issue codes, never the rejected value. */
export interface FieldIssue {
  field: string;
  issue: string;
}
export type ErrorDetails = readonly FieldIssue[];

export abstract class AppError extends Error {
  abstract readonly status: number;
  abstract readonly code: string;

  constructor(
    message: string,
    readonly details?: ErrorDetails,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  readonly status = 400;
  readonly code = 'invalid_request';
  constructor(details?: readonly FieldIssue[], options?: { cause?: unknown }) {
    super('The request is invalid.', details, options);
  }
}

export class UnauthenticatedError extends AppError {
  readonly status = 401;
  readonly code = 'unauthenticated';
  constructor(options?: { cause?: unknown }) {
    super('Authentication is required.', undefined, options);
  }
}

export class ForbiddenError extends AppError {
  readonly status = 403;
  readonly code = 'forbidden';
  constructor(options?: { cause?: unknown }) {
    super('You are not allowed to do this.', undefined, options);
  }
}

/** Not found OR not yours: identical on purpose (AUTHORIZATION.md rule 4). */
export class NotFoundError extends AppError {
  readonly status = 404;
  readonly code = 'not_found';
  constructor(options?: { cause?: unknown }) {
    super('The resource was not found.', undefined, options);
  }
}

export class ConflictError extends AppError {
  readonly status = 409;
  constructor(
    readonly code: string = 'conflict',
    options?: { cause?: unknown },
  ) {
    super('The request conflicts with the current state.', undefined, options);
  }
}

export class BusinessRuleError extends AppError {
  readonly status = 422;
  constructor(
    readonly code: string,
    message = 'The request was refused by a business rule.',
  ) {
    super(message);
  }
}

export class PayloadTooLargeError extends AppError {
  readonly status = 413;
  readonly code = 'payload_too_large';
  constructor() {
    super('The request body is too large.');
  }
}

export class RateLimitedError extends AppError {
  readonly status = 429;
  readonly code = 'rate_limited';
  constructor() {
    super('Too many requests. Try again later.');
  }
}

export class DependencyError extends AppError {
  readonly status = 503;
  readonly code = 'dependency_unavailable';
  constructor(options?: { cause?: unknown }) {
    super('A service this request depends on is unavailable.', undefined, options);
  }
}

export const INTERNAL_ERROR = { status: 500, code: 'internal_error', message: 'Something went wrong.' } as const;
