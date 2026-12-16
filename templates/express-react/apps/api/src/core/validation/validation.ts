// Input validation (guidelines/API-DESIGN.md, security area 05). Every route declares Zod schemas for
// what it reads; core validates them before the handler runs:
//   - request schemas are strict (z.strictObject): unknown and read-only fields get 400 (mass assignment);
//   - a route without a query or body schema accepts none;
//   - only the headers a route declares reach it; every other header stays invisible to features;
//   - text with a NUL character or a lone surrogate is refused (invalid_character): PostgreSQL cannot store
//     the first (a 500 before, found by the ZAP scan) and would silently change the second;
//   - errors list field names and issue codes, never the submitted value.

import { z } from 'zod';
import { type FieldIssue, ValidationError } from '../errors/errors.js';

export interface RequestSchemas {
  params?: z.ZodType | undefined;
  query?: z.ZodType | undefined;
  body?: z.ZodType | undefined;
  headers?: z.ZodType | undefined;
}

export interface RawInput {
  params: unknown;
  query: unknown;
  body: unknown;
  headers: Readonly<Record<string, unknown>>;
}

export interface ParsedInput {
  params: unknown;
  query: unknown;
  body: unknown;
  headers: unknown;
}

const NOTHING = z.strictObject({});

/** True for z.strictObject(...): unknown keys are rejected, not dropped or kept. */
export function isStrictObject(schema: unknown): boolean {
  return schema instanceof z.ZodObject && schema.def.catchall?._zod.def.type === 'never';
}

function toIssues(error: z.ZodError, prefix: string): FieldIssue[] {
  const name = (path: PropertyKey[]) => [prefix, ...path.map(String)].filter(Boolean).join('.');
  return error.issues.flatMap((issue): FieldIssue[] =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({ field: name([...issue.path, key]), issue: issue.code }))
      : [{ field: name(issue.path), issue: issue.code }],
  );
}

/** False for a NUL character or a UTF-16 surrogate without its pair. */
function isStorableText(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0) return false;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

/** Field names of every string in a parsed value that cannot be stored as sent. */
function badText(value: unknown, path: string[]): string[] {
  if (typeof value === 'string') return isStorableText(value) ? [] : [path.join('.')];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => badText(inner, [...path, key]));
}

function pickHeaders(schema: z.ZodType, headers: RawInput['headers']): Record<string, unknown> {
  if (!(schema instanceof z.ZodObject)) return {};
  return Object.fromEntries(
    Object.keys(schema.shape)
      .filter((name) => headers[name.toLowerCase()] !== undefined)
      .map((name) => [name, headers[name.toLowerCase()]]),
  );
}

/** Parses every part of the request, or throws one ValidationError (400) listing every problem. */
export function validateInput(schemas: RequestSchemas, raw: RawInput): ParsedInput {
  const issues: FieldIssue[] = [];
  const parse = (schema: z.ZodType, value: unknown, prefix: string): unknown => {
    const result = schema.safeParse(value);
    if (result.success) {
      const bad = badText(result.data, prefix ? [prefix] : []);
      issues.push(...bad.map((field) => ({ field, issue: 'invalid_character' })));
      return result.data;
    }
    issues.push(...toIssues(result.error, prefix));
    return undefined;
  };
  const parsed = {
    params: schemas.params ? parse(schemas.params, raw.params, 'params') : {},
    query: parse(schemas.query ?? NOTHING, raw.query ?? {}, 'query'),
    body: parse(schemas.body ?? NOTHING, raw.body ?? {}, ''),
    headers: schemas.headers ? parse(schemas.headers, pickHeaders(schemas.headers, raw.headers), 'headers') : {},
  };
  if (issues.length > 0) throw new ValidationError(issues);
  return parsed;
}
