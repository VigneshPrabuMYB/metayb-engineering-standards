// The ONLY outbound HTTP client (STANDARDS.md rule 3). Every call has a timeout, goes only to an
// allowlisted host (HTTP_ALLOWED_HOSTS) over https, never follows redirects (SSRF), and turns
// failures into DependencyError. Idempotent GETs are retried a little.

import { Injectable } from '@nestjs/common';
import { AppConfig } from '../config/config';
import { DependencyError } from '../errors/errors';
import { AppLogger } from '../logging/logger';

export interface HttpRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  json?: unknown;
  timeoutMs?: number;
}

export interface HttpResponse<T> {
  status: number;
  body: T;
}

const GET_RETRIES = 2;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export class OutboundUrlError extends Error {}

/** Throws OutboundUrlError unless the URL is allowed. Exported for tests. */
export function checkUrl(raw: string, allowedHosts: readonly string[], isProduction: boolean): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new OutboundUrlError('Outbound URL is not valid.');
  }
  const local = LOCAL_HOSTS.has(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local && !isProduction)) {
    throw new OutboundUrlError('Outbound calls must use https.');
  }
  if (url.username || url.password) throw new OutboundUrlError('Credentials in outbound URLs are not allowed.');
  if (!allowedHosts.includes(url.host) && !allowedHosts.includes(url.hostname)) {
    throw new OutboundUrlError(`Outbound host "${url.hostname}" is not in HTTP_ALLOWED_HOSTS.`);
  }
  return url;
}

@Injectable()
export class HttpClient {
  private readonly logger: AppLogger;

  constructor(
    private readonly config: AppConfig,
    logger: AppLogger,
  ) {
    this.logger = logger.child('http');
  }

  async request<T = unknown>(req: HttpRequest): Promise<HttpResponse<T>> {
    const url = checkUrl(req.url, this.config.http.allowedHosts, this.config.isProduction);
    const method = req.method ?? 'GET';
    const attempts = method === 'GET' ? GET_RETRIES + 1 : 1;
    let lastError: unknown;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        return await this.once<T>(url, method, req);
      } catch (err) {
        lastError = err;
        this.logger.warn('outbound call failed', { host: url.hostname, method, attempt });
      }
    }
    throw new DependencyError({ cause: lastError });
  }

  private async once<T>(url: URL, method: string, req: HttpRequest): Promise<HttpResponse<T>> {
    const res = await fetch(url, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(req.timeoutMs ?? this.config.http.timeoutMs),
      headers: {
        accept: 'application/json',
        ...(req.json !== undefined ? { 'content-type': 'application/json' } : {}),
        ...req.headers,
      },
      body: req.json !== undefined ? JSON.stringify(req.json) : undefined,
    });
    if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
  }
}
