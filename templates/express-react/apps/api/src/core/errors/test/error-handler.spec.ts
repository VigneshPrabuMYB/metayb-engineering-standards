import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import type { Logger } from '../../logging/logger.js';
import { errorHandler, RouteNotFound, toAppError } from '../error-handler.js';
import {
  ConflictError,
  NotFoundError,
  PayloadTooLargeError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from '../errors.js';

function fakeLogger() {
  const lines: { level: string; message: string; fields: Record<string, unknown> }[] = [];
  const logger = {
    child: () => logger,
    info: (message: string, fields: Record<string, unknown>) => lines.push({ level: 'info', message, fields }),
    error: (message: string, fields: Record<string, unknown>) => lines.push({ level: 'error', message, fields }),
  } as unknown as Logger;
  return { logger, lines };
}

function fakeResponse() {
  const sent: { status?: number; body?: unknown } = {};
  const res = {
    headersSent: false,
    status(code: number) {
      sent.status = code;
      return res;
    },
    json(body: unknown) {
      sent.body = body;
      return res;
    },
  };
  return { res: res as unknown as Response, sent };
}

const request = (authorization?: string) => ({ headers: { authorization } }) as unknown as Request;
const noNext = (() => undefined) as NextFunction;

async function handle(error: unknown, options: Parameters<typeof errorHandler>[1] = {}, authorization?: string) {
  const { logger, lines } = fakeLogger();
  const { res, sent } = fakeResponse();
  await errorHandler(logger, options)(error, request(authorization), res, noNext);
  return { sent: sent as { status: number; body: { error: Record<string, unknown> } }, lines };
}

describe('toAppError', () => {
  it('keeps typed errors', () => {
    const e = new ConflictError('already_exists');
    expect(toAppError(e)).toBe(e);
  });

  it('maps body-parser errors', () => {
    expect(toAppError({ type: 'entity.too.large', status: 413 })).toBeInstanceOf(PayloadTooLargeError);
    expect(toAppError({ type: 'entity.parse.failed', status: 400 })).toBeInstanceOf(ValidationError);
    expect(toAppError({ status: 415, type: 'encoding.unsupported' })).toBeInstanceOf(ValidationError);
  });

  it('leaves unknown errors unmapped', () => {
    expect(toAppError(new Error('boom'))).toBeUndefined();
    expect(toAppError('a string')).toBeUndefined();
  });
});

describe('errorHandler', () => {
  it('returns the standard error shape with a generic message and an errorId', async () => {
    const { sent } = await handle(new RateLimitedError());
    expect(sent.status).toBe(429);
    expect(sent.body).toEqual({
      error: { code: 'rate_limited', message: expect.any(String), errorId: expect.stringMatching(/^[0-9a-f-]{36}$/) },
    });
  });

  it('never returns exception text or stack traces; logs them with the same errorId', async () => {
    const { sent, lines } = await handle(new Error('db password is hunter-two at /srv/x.ts:1'));
    expect(sent.status).toBe(500);
    expect(sent.body.error).toEqual({
      code: 'internal_error',
      message: 'Something went wrong.',
      errorId: expect.any(String),
    });
    expect(JSON.stringify(sent.body)).not.toMatch(/hunter|srv/);
    expect(lines[0]).toMatchObject({
      level: 'error',
      fields: { errorId: sent.body.error.errorId, message: expect.stringContaining('hunter') },
    });
  });

  it('includes validation details (field names and issue codes, not values)', async () => {
    const { sent } = await handle(new ValidationError([{ field: 'title', issue: 'too_big' }]));
    expect(sent.status).toBe(400);
    expect(sent.body.error.details).toEqual([{ field: 'title', issue: 'too_big' }]);
  });

  it('does nothing once headers are sent (Express closes the connection)', async () => {
    const { logger } = fakeLogger();
    const { res, sent } = fakeResponse();
    (res as { headersSent: boolean }).headersSent = true;
    let passed: unknown;
    await errorHandler(logger)(new Error('late'), request(), res, ((e: unknown) => (passed = e)) as NextFunction);
    expect(sent.status).toBeUndefined();
    expect(passed).toBeInstanceOf(Error);
  });
});

describe('errorHandler: unknown routes (decided 2026-12-09)', () => {
  const login = (valid: boolean | 'throws') => async () => {
    if (valid === 'throws') throw new Error('issuer down');
    return valid;
  };

  it('answers 401 when the caller has no valid login, so the route table stays hidden', async () => {
    const { sent } = await handle(new RouteNotFound(), { hasValidLogin: login(false) });
    expect(sent.status).toBe(401);
    expect(sent.body.error.code).toBe('unauthenticated');
  });

  it('answers 404 to a caller with a valid login', async () => {
    const { sent } = await handle(new RouteNotFound(), { hasValidLogin: login(true) }, 'Bearer a.b.c');
    expect(sent.status).toBe(404);
    expect(sent.body.error.code).toBe('not_found');
  });

  it('answers 401 if checking the login fails', async () => {
    const { sent } = await handle(new RouteNotFound(), { hasValidLogin: login('throws') });
    expect(sent.status).toBe(401);
  });

  it('leaves a 404 from the app itself (not found / not yours) alone', async () => {
    const { sent } = await handle(new NotFoundError(), { hasValidLogin: login(false) });
    expect(sent.status).toBe(404);
  });

  it('a 401 from the app is passed through unchanged', async () => {
    const { sent } = await handle(new UnauthenticatedError(), { hasValidLogin: login(true) });
    expect(sent.status).toBe(401);
  });
});
