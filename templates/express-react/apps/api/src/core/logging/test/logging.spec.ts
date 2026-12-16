import { describe, expect, it } from 'vitest';
import { Writable } from 'node:stream';
import { Logger, AuditLogger, createPinoLogger } from '../logger.js';
import { REDACTED, redact } from '../redact.js';
import { currentRequestId, requestContextMiddleware, runWithContext } from '../request-context.js';

function capture() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _enc, done) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      done();
    },
  });
  return { lines, pinoLogger: createPinoLogger('debug', stream) };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('redact', () => {
  it('replaces secrets at any depth and masks personal fields', () => {
    const out = redact({
      password: 'p@ss',
      user: { email: 'jane@example.com', phone: '5551234567', name: 'Jane' },
      headers: { authorization: 'Bearer x', cookie: 'sid=1' },
      list: [{ accessToken: 't' }],
    });
    expect(out).toEqual({
      password: REDACTED,
      user: { email: 'j***@example.com', phone: '********67', name: 'Jane' },
      headers: { authorization: REDACTED, cookie: REDACTED },
      list: [{ accessToken: REDACTED }],
    });
  });

  it('does not mutate the input and survives cycles', () => {
    const input: Record<string, unknown> = { token: 'x' };
    input.self = input;
    expect(() => redact(input)).not.toThrow();
    expect(input.token).toBe('x');
  });
});

describe('Logger', () => {
  it('writes JSON lines with redaction and the request id', async () => {
    const { lines, pinoLogger } = capture();
    const logger = new Logger(pinoLogger).child('notes');
    runWithContext({ requestId: 'req-12345678' }, () => logger.info('created', { noteId: 'n1', password: 'secret' }));
    await flush();
    expect(lines[0]).toEqual(
      expect.objectContaining({
        level: 'info',
        message: 'created',
        context: 'notes',
        requestId: 'req-12345678',
        noteId: 'n1',
        password: REDACTED,
      }),
    );
  });

  it('writes audit records to their own channel', async () => {
    const { lines, pinoLogger } = capture();
    new AuditLogger(pinoLogger).record('wider_access', { actorId: 'a1', ids: ['n1'] });
    await flush();
    expect(lines[0]).toEqual(expect.objectContaining({ channel: 'audit', event: 'wider_access', actorId: 'a1' }));
  });
});

describe('requestContextMiddleware', () => {
  function run(header?: string) {
    const headers: Record<string, string> = {};
    let seen: string | undefined;
    const req = { header: () => header } as never;
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as never;
    requestContextMiddleware(req, res, () => (seen = currentRequestId()));
    return { headers, seen };
  }

  it('creates a request id and echoes it', () => {
    const { headers, seen } = run();
    expect(seen).toMatch(/^[0-9a-f-]{36}$/);
    expect(headers['x-request-id']).toBe(seen);
  });

  it('keeps a well-formed incoming id and replaces a malformed one', () => {
    expect(run('abc-12345678').seen).toBe('abc-12345678');
    expect(run('<script>').seen).not.toBe('<script>');
  });
});
