import { BadRequestException, ForbiddenException, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { AppLogger } from '../../logging/logger';
import { GlobalErrorFilter, toAppError } from '../error.filter';
import { ConflictError, NotFoundError, PayloadTooLargeError, RateLimitedError, ValidationError } from '../errors';

function fakeHost() {
  const res = { statusCode: 0, body: undefined as unknown };
  const response = {
    status(code: number) {
      res.statusCode = code;
      return this;
    },
    json(body: unknown) {
      res.body = body;
    },
  };
  const request = { headers: {} };
  const host = {
    switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }),
  } as unknown as ArgumentsHost;
  return { host, res };
}

function fakeLogger() {
  const calls: { level: string; fields: Record<string, unknown> }[] = [];
  const logger = {
    child: () => logger,
    info: (_m: string, fields: Record<string, unknown>) => calls.push({ level: 'info', fields }),
    error: (_m: string, fields: Record<string, unknown>) => calls.push({ level: 'error', fields }),
  } as unknown as AppLogger;
  return { logger, calls };
}

describe('toAppError', () => {
  it('maps framework errors to typed errors', () => {
    expect(toAppError(new NotFoundException())).toBeInstanceOf(NotFoundError);
    expect(toAppError(new PayloadTooLargeException())).toBeInstanceOf(PayloadTooLargeError);
    expect(toAppError(new ThrottlerException())).toBeInstanceOf(RateLimitedError);
    expect(toAppError(new BadRequestException('Unexpected token < in JSON'))).toBeInstanceOf(ValidationError);
    expect(toAppError(new ForbiddenException())?.status).toBe(403);
  });

  it('maps body-parser errors', () => {
    expect(toAppError({ type: 'entity.too.large', status: 413 })).toBeInstanceOf(PayloadTooLargeError);
    expect(toAppError({ type: 'entity.parse.failed', status: 400 })).toBeInstanceOf(ValidationError);
  });

  it('leaves unknown errors unmapped', () => {
    expect(toAppError(new Error('boom'))).toBeUndefined();
  });
});

describe('GlobalErrorFilter', () => {
  it('returns the standard error shape with a generic message and an errorId', () => {
    const { logger } = fakeLogger();
    const { host, res } = fakeHost();
    new GlobalErrorFilter(logger).catch(new ConflictError('note_title_taken'), host);
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'note_title_taken',
        message: 'The request conflicts with the current state.',
        errorId: expect.any(String),
      },
    });
  });

  it('never returns exception text or stack traces; logs them with the same errorId', () => {
    const { logger, calls } = fakeLogger();
    const { host, res } = fakeHost();
    new GlobalErrorFilter(logger).catch(new Error('connection to db-internal-01:5432 refused'), host);
    expect(res.statusCode).toBe(500);
    const body = res.body as { error: { code: string; message: string; errorId: string } };
    expect(body.error.code).toBe('internal_error');
    expect(JSON.stringify(body)).not.toMatch(/db-internal|5432|stack/);
    expect(calls[0]).toEqual({
      level: 'error',
      fields: expect.objectContaining({ errorId: body.error.errorId, stack: expect.any(String) }),
    });
  });

  it('includes validation details (field names and rules, not values)', () => {
    const { logger } = fakeLogger();
    const { host, res } = fakeHost();
    new GlobalErrorFilter(logger).catch(
      new ValidationError({ fields: [{ field: 'title', rules: ['maxLength'] }] }),
      host,
    );
    expect(res.body).toEqual({
      error: expect.objectContaining({
        code: 'invalid_request',
        details: { fields: [{ field: 'title', rules: ['maxLength'] }] },
      }),
    });
  });
});

describe('GlobalErrorFilter: unknown routes (decided 2026-12-09)', () => {
  // Nest's router answers an unknown path or method with NotFoundException before any guard runs.
  const unknownRoute = () => new NotFoundException('Cannot GET /v1/nope');

  it('answers 401 when the caller has no valid login, so the route table stays hidden', async () => {
    const { host, res } = fakeHost();
    await new GlobalErrorFilter(fakeLogger().logger, { hasValidLogin: async () => false }).catch(unknownRoute(), host);
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: expect.objectContaining({ code: 'unauthenticated' }) });
  });

  it('answers 404 to a caller with a valid login', async () => {
    const { host, res } = fakeHost();
    await new GlobalErrorFilter(fakeLogger().logger, { hasValidLogin: async () => true }).catch(unknownRoute(), host);
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: expect.objectContaining({ code: 'not_found' }) });
  });

  it('answers 401 if checking the login fails', async () => {
    const { host, res } = fakeHost();
    const hasValidLogin = async () => Promise.reject(new Error('JWKS unreachable'));
    await new GlobalErrorFilter(fakeLogger().logger, { hasValidLogin }).catch(unknownRoute(), host);
    expect(res.statusCode).toBe(401);
  });

  it('leaves a 404 from the app itself (not found / not yours) alone', async () => {
    const { host, res } = fakeHost();
    const hasValidLogin = jest.fn(async () => false);
    await new GlobalErrorFilter(fakeLogger().logger, { hasValidLogin }).catch(new NotFoundError(), host);
    expect(res.statusCode).toBe(404);
    expect(hasValidLogin).not.toHaveBeenCalled();
  });
});
