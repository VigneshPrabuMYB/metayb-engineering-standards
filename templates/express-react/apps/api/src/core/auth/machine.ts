// Machine callers (security area 09, decided 2026-12-14): webhooks, schedulers and services have no
// user token. A route names its caller (`caller: '<name>'`); core runs that verifier before the body
// is used, and the caller acts as the system actor `system:<name>`, with its own policy rows.
// Secrets come from src/core/config; register the verifiers in src/app.ts.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { UnauthenticatedError } from '../errors/errors.js';
import type { Actor } from './types.js';

export interface MachineRequest {
  headers: Readonly<Record<string, string | string[] | undefined>>;
  /** The exact bytes received; signatures are checked over these, never over re-serialised JSON. */
  rawBody?: Buffer;
}

export interface MachineVerifier {
  readonly name: string;
  verify(request: MachineRequest): Promise<Actor>;
}

const MIN_SECRET_LENGTH = 16;
const NAME = /^[a-z][a-z0-9-]*$/;

const systemActor = (name: string): Actor =>
  Object.freeze({ id: `system:${name}`, roles: Object.freeze(['system'] as const) });

function header(request: MachineRequest, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()];
  return typeof value === 'string' ? value : undefined;
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function checkSettings(name: string, secret: string, what: string): void {
  if (!NAME.test(name))
    throw new Error(`Machine caller name "${name}" must be lower-case words, e.g. "billing-webhook".`);
  if (secret.length < MIN_SECRET_LENGTH)
    throw new Error(`Machine caller "${name}": the ${what} must be at least ${MIN_SECRET_LENGTH} characters.`);
}

/** Incoming webhook signed with HMAC-SHA256 over the raw body: header value "sha256=<hex>". */
export function hmacSignature(options: { name: string; secret: string; header: string }): MachineVerifier {
  checkSettings(options.name, options.secret, 'signing secret');
  return {
    name: options.name,
    async verify(request) {
      const received = header(request, options.header);
      if (!received || !request.rawBody) throw new UnauthenticatedError();
      const expected = `sha256=${createHmac('sha256', options.secret).update(request.rawBody).digest('hex')}`;
      if (!sameText(received, expected)) throw new UnauthenticatedError();
      return systemActor(options.name);
    },
  };
}

/** Scheduler or service calling with a shared key in a header. */
export function serviceKey(options: { name: string; key: string; header: string }): MachineVerifier {
  checkSettings(options.name, options.key, 'key');
  return {
    name: options.name,
    async verify(request) {
      const received = header(request, options.header);
      if (!received || !sameText(received, options.key)) throw new UnauthenticatedError();
      return systemActor(options.name);
    },
  };
}
