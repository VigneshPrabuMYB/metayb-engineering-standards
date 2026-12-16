import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { loadConfig } from '../../config/config.js';
import { DependencyError } from '../../errors/errors.js';
import type { Logger } from '../../logging/logger.js';
import { checkUrl, HttpClient, OutboundUrlError } from '../http-client.js';

const quietLogger = { child: () => quietLogger, warn: () => undefined } as unknown as Logger;

describe('checkUrl', () => {
  const allowed = ['api.partner.example'];

  it('allows https to an allowlisted host', () => {
    expect(checkUrl('https://api.partner.example/v1/x', allowed, true).hostname).toBe('api.partner.example');
  });

  it.each([
    ['a host not on the allowlist', 'https://evil.example/'],
    ['plain http', 'http://api.partner.example/'],
    ['credentials in the URL', 'https://user:pw@api.partner.example/'],
    ['an invalid URL', 'not a url'],
  ])('refuses %s', (_name, url) => {
    expect(() => checkUrl(url, allowed, true)).toThrow(OutboundUrlError);
  });

  it('allows http to localhost only outside production', () => {
    expect(() => checkUrl('http://localhost:9999/', ['localhost'], false)).not.toThrow();
    expect(() => checkUrl('http://localhost:9999/', ['localhost'], true)).toThrow(OutboundUrlError);
  });
});

describe('HttpClient', () => {
  let server: Server;
  let base: string;
  let hits = 0;

  beforeAll(async () => {
    server = createServer((req, res) => {
      hits++;
      if (req.url === '/ok') return void res.end(JSON.stringify({ hello: 'world' }));
      if (req.url === '/fail') return void ((res.statusCode = 503), res.end());
      if (req.url === '/redirect') return void (res.writeHead(302, { location: 'https://evil.example/' }), res.end());
      if (req.url === '/slow') return void setTimeout(() => res.end('{}'), 1000).unref(); // never keeps the test run alive
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });

  const client = () =>
    new HttpClient(
      loadConfig({
        DATABASE_URL: 'postgresql://x:y@localhost/db',
        AUTH_ISSUER: 'http://localhost',
        AUTH_AUDIENCE: 'a',
        HTTP_ALLOWED_HOSTS: 'localhost',
        HTTP_TIMEOUT_MS: '200',
      }),
      quietLogger,
    );

  it('returns parsed JSON', async () => {
    await expect(client().request({ url: `${base}/ok` })).resolves.toEqual({ status: 200, body: { hello: 'world' } });
  });

  it('retries a failing GET, then throws DependencyError', async () => {
    hits = 0;
    await expect(client().request({ url: `${base}/fail` })).rejects.toBeInstanceOf(DependencyError);
    expect(hits).toBe(3);
  });

  it('does not retry a POST', async () => {
    hits = 0;
    await expect(client().request({ method: 'POST', url: `${base}/fail`, json: {} })).rejects.toBeInstanceOf(
      DependencyError,
    );
    expect(hits).toBe(1);
  });

  it('never follows redirects and times out slow calls', async () => {
    await expect(client().request({ url: `${base}/redirect` })).rejects.toBeInstanceOf(DependencyError);
    await expect(client().request({ method: 'POST', url: `${base}/slow` })).rejects.toBeInstanceOf(DependencyError);
  });
});
