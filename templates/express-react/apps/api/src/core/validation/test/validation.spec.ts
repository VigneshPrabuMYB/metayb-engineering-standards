import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ValidationError } from '../../errors/errors.js';
import { isStrictObject, validateInput } from '../validation.js';

const schemas = {
  params: z.strictObject({ id: z.uuid() }),
  query: z.strictObject({ limit: z.coerce.number().int().min(1).max(100).default(20) }),
  body: z.strictObject({ title: z.string().min(1).max(10), tags: z.array(z.string()).max(2).optional() }),
  headers: z.strictObject({ 'idempotency-key': z.uuid() }),
};

const ID = '00000000-0000-4000-8000-000000000001';
const raw = (over: { params?: unknown; query?: unknown; body?: unknown; headers?: Record<string, unknown> } = {}) => ({
  params: { id: ID },
  query: {},
  body: { title: 'hello' },
  headers: { 'idempotency-key': ID, authorization: 'Bearer x', 'user-agent': 'test' },
  ...over,
});

function issues(input: ReturnType<typeof raw>): unknown {
  try {
    validateInput(schemas, input);
  } catch (e) {
    expect(e).toBeInstanceOf(ValidationError);
    return (e as ValidationError).details;
  }
  throw new Error('expected a ValidationError');
}

describe('validateInput', () => {
  it('returns typed, parsed values for every declared part', () => {
    expect(validateInput(schemas, raw())).toEqual({
      params: { id: ID },
      query: { limit: 20 },
      body: { title: 'hello' },
      headers: { 'idempotency-key': ID },
    });
  });

  it('passes only the declared headers; every other header stays invisible (decided 2026-12-14)', () => {
    expect(validateInput(schemas, raw()).headers).toEqual({ 'idempotency-key': ID });
    expect(validateInput({}, raw({ body: undefined })).headers).toEqual({});
  });

  it('rejects unknown fields (mass assignment) with 400', () => {
    expect(issues(raw({ body: { title: 'hi', ownerId: 'x' } }))).toEqual([
      { field: 'ownerId', issue: 'unrecognized_keys' },
    ]);
    expect(issues(raw({ query: { limit: '5', admin: 'true' } }))).toEqual([
      { field: 'query.admin', issue: 'unrecognized_keys' },
    ]);
  });

  it('names fields and issue codes, including nested ones, never the submitted values', () => {
    const secretLooking = 'x'.repeat(11);
    const details = issues(raw({ params: { id: 'nope' }, body: { title: secretLooking, tags: ['a', 3] } }));
    expect(details).toEqual([
      { field: 'params.id', issue: 'invalid_format' },
      { field: 'title', issue: 'too_big' },
      { field: 'tags.1', issue: 'invalid_type' },
    ]);
    expect(JSON.stringify(details)).not.toContain(secretLooking);
  });

  it('treats a missing body as an empty object, so required fields are reported', () => {
    expect(issues(raw({ body: undefined }))).toEqual([{ field: 'title', issue: 'invalid_type' }]);
  });

  it('refuses text the database cannot store as sent: NUL characters and lone surrogates (found by the ZAP scan)', () => {
    const nul = String.fromCharCode(0);
    const lone = String.fromCharCode(0xd800);
    expect(issues(raw({ body: { title: `a${nul}b` } }))).toEqual([{ field: 'title', issue: 'invalid_character' }]);
    expect(issues(raw({ body: { title: `a${lone}` } }))).toEqual([{ field: 'title', issue: 'invalid_character' }]);
    expect(issues(raw({ body: { title: 'ok', tags: ['fine', `x${nul}`] } }))).toEqual([
      { field: 'tags.1', issue: 'invalid_character' },
    ]);
    expect(validateInput(schemas, raw({ body: { title: '😀 ok' } })).body).toEqual({ title: '😀 ok' });
  });

  it('refuses a body when the route declares none', () => {
    expect(() => validateInput({}, raw({ body: { anything: 1 } }))).toThrow(ValidationError);
    expect(validateInput({}, raw({ body: {} })).body).toEqual({});
  });
});

describe('isStrictObject', () => {
  it('accepts only strict object schemas for request input', () => {
    expect(isStrictObject(z.strictObject({ a: z.string() }))).toBe(true);
    expect(isStrictObject(z.object({ a: z.string() }))).toBe(false);
    expect(isStrictObject(z.looseObject({ a: z.string() }))).toBe(false);
    expect(isStrictObject(z.string())).toBe(false);
  });
});
