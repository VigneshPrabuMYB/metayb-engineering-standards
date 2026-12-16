// The only way the web app calls the API. Adds the access token, never sends cookies, and checks
// every response against its Zod contract before the page uses it (security area 06).

import { z } from 'zod';
import type { AuthClient } from '../auth/auth-client';

export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface FieldIssue {
  readonly field: string;
  readonly issue: string;
}

/** An error the API (or the network) reported. message is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly errorId?: string,
    readonly details?: readonly FieldIssue[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The API answered, but not in the agreed shape. Never use such data. */
export class ApiContractError extends Error {
  constructor(readonly path: string) {
    super(`The API response for ${path} did not match its contract.`);
    this.name = 'ApiContractError';
  }
}

const ErrorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    errorId: z.string().optional(),
    details: z.array(z.object({ field: z.string(), issue: z.string() })).optional(),
  }),
});

export interface ApiClientOptions {
  readonly baseUrl: string;
  readonly auth: AuthClient;
  readonly fetchFn?: typeof fetch;
}

export interface RequestOptions<S extends z.ZodType> {
  readonly schema: S;
  readonly body?: unknown;
}

export interface ApiClient {
  request<S extends z.ZodType>(method: ApiMethod, path: string, options: RequestOptions<S>): Promise<z.infer<S>>;
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  const parsed = ErrorBody.safeParse(await readJson(res));
  if (!parsed.success) return new ApiError(res.status, 'unexpected_response', 'The server gave an unexpected answer.');
  const { code, message, errorId, details } = parsed.data.error;
  return new ApiError(res.status, code, message, errorId, details);
}

export function createApiClient({ baseUrl, auth, fetchFn = fetch }: ApiClientOptions): ApiClient {
  async function send(method: ApiMethod, path: string, body: unknown): Promise<Response> {
    if (!path.startsWith('/')) throw new Error(`API path must start with "/": ${path}`);
    const token = await auth.accessToken();
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    const init: RequestInit = { method, headers, credentials: 'omit' };
    if (body !== undefined) init.body = JSON.stringify(body);
    try {
      return await fetchFn(`${baseUrl}${path}`, init);
    } catch {
      throw new ApiError(0, 'network_error', 'The server could not be reached.');
    }
  }

  return {
    async request(method, path, { schema, body }) {
      const res = await send(method, path, body);
      if (!res.ok) throw await toApiError(res);
      const data = res.status === 204 ? undefined : await readJson(res);
      const parsed = schema.safeParse(data);
      if (!parsed.success) throw new ApiContractError(path);
      return parsed.data;
    },
  };
}
