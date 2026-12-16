import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { AuthClient } from '../../auth/auth-client';
import { ApiContractError, ApiError, createApiClient } from '../api-client';

const Health = z.strictObject({ status: z.literal('ok') });

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function fakeAuth(token?: string): AuthClient {
  return {
    localOnly: false,
    signIn: vi.fn(async () => undefined),
    signOut: vi.fn(async () => undefined),
    currentUser: () => undefined,
    accessToken: async () => token,
    subscribe: () => () => undefined,
  };
}

function client(fetchFn: typeof fetch, token?: string) {
  return createApiClient({ baseUrl: 'http://localhost:3000', auth: fakeAuth(token), fetchFn });
}

describe('createApiClient', () => {
  it('calls the API with the bearer token, never with cookies, and returns validated data', async () => {
    const fetchFn = vi.fn(async () => json(200, { status: 'ok' }));
    await expect(client(fetchFn, 'tok.en.sig').request('GET', '/v1/health', { schema: Health })).resolves.toEqual({
      status: 'ok',
    });
    expect(fetchFn).toHaveBeenCalledWith('http://localhost:3000/v1/health', {
      method: 'GET',
      headers: { accept: 'application/json', authorization: 'Bearer tok.en.sig' },
      credentials: 'omit',
    });
  });

  it('sends no authorization header when nobody is signed in, and sends JSON bodies', async () => {
    const fetchFn = vi.fn(async () => json(201, { status: 'ok' }));
    await client(fetchFn).request('POST', '/v1/things', { schema: Health, body: { title: 'x' } });
    expect(fetchFn).toHaveBeenCalledWith('http://localhost:3000/v1/things', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      credentials: 'omit',
      body: '{"title":"x"}',
    });
  });

  it('returns undefined for 204 No Content', async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 204 }));
    await expect(
      client(fetchFn, 't.o.k').request('DELETE', '/v1/things/1', { schema: z.undefined() }),
    ).resolves.toBeUndefined();
  });

  it('turns the API error format into an ApiError the page can show', async () => {
    const details = [{ field: 'title', issue: 'Required' }];
    const fetchFn = vi.fn(async () =>
      json(400, { error: { code: 'validation_failed', message: 'Invalid input.', errorId: 'e-1', details } }),
    );
    const error = await client(fetchFn)
      .request('GET', '/v1/x', { schema: Health })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'validation_failed',
      message: 'Invalid input.',
      errorId: 'e-1',
      details,
    });
  });

  it('gives a generic ApiError when the error body is not the API format', async () => {
    const fetchFn = vi.fn(async () => new Response('<html>bad gateway</html>', { status: 502 }));
    await expect(client(fetchFn).request('GET', '/v1/x', { schema: Health })).rejects.toMatchObject({
      status: 502,
      code: 'unexpected_response',
    });
  });

  it('gives a network ApiError when the API cannot be reached', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(client(fetchFn).request('GET', '/v1/x', { schema: Health })).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    });
  });

  it('refuses a success response that breaks the contract instead of using it', async () => {
    const fetchFn = vi.fn(async () => json(200, { status: 'ok', extra: '<script>' }));
    await expect(client(fetchFn).request('GET', '/v1/health', { schema: Health })).rejects.toBeInstanceOf(
      ApiContractError,
    );
  });

  it('only calls paths on the API, never full URLs', async () => {
    const fetchFn = vi.fn(async () => json(200, { status: 'ok' }));
    await expect(client(fetchFn).request('GET', 'https://evil.example/v1', { schema: Health })).rejects.toThrow(/path/);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
