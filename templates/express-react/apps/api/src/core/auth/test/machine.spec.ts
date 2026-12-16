import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { UnauthenticatedError } from '../../errors/errors.js';
import { hmacSignature, serviceKey } from '../machine.js';

// Built at runtime, so no credential-shaped literal is committed.
const SECRET = ['test', 'only', 'signing', 'value'].join('-');
const body = Buffer.from('{"event":"paid","id":"inv-1"}');
const sign = (raw: Buffer, secret = SECRET) => `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;

describe('hmacSignature (incoming webhooks)', () => {
  const verifier = hmacSignature({ name: 'billing-webhook', secret: SECRET, header: 'x-signature' });

  it('accepts a body signed with the shared secret and acts as a system actor', async () => {
    const actor = await verifier.verify({ headers: { 'x-signature': sign(body) }, rawBody: body });
    expect(actor).toEqual({ id: 'system:billing-webhook', roles: ['system'] });
  });

  it.each([
    ['no signature', {}],
    ['a signature over another body', { 'x-signature': sign(Buffer.from('{"event":"refund"}')) }],
    ['a signature with another secret', { 'x-signature': sign(body, 'other') }],
    ['a malformed signature', { 'x-signature': 'sha256=zz' }],
  ])('refuses %s with UnauthenticatedError', async (_name, headers) => {
    await expect(verifier.verify({ headers, rawBody: body })).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it('refuses a request without a body', async () => {
    await expect(verifier.verify({ headers: { 'x-signature': sign(body) } })).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it('refuses an empty secret at startup', () => {
    expect(() => hmacSignature({ name: 'x', secret: '', header: 'x-signature' })).toThrow(/secret/);
  });
});

describe('serviceKey (schedulers and services)', () => {
  const verifier = serviceKey({ name: 'nightly-job', key: SECRET, header: 'x-service-key' });

  it('accepts the configured key', async () => {
    await expect(verifier.verify({ headers: { 'x-service-key': SECRET } })).resolves.toEqual({
      id: 'system:nightly-job',
      roles: ['system'],
    });
  });

  it('refuses a missing or wrong key', async () => {
    await expect(verifier.verify({ headers: {} })).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(verifier.verify({ headers: { 'x-service-key': `${SECRET}x` } })).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it('refuses a short key at startup', () => {
    expect(() => serviceKey({ name: 'x', key: 'short', header: 'x-service-key' })).toThrow(/at least 16/);
  });
});
