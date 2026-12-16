// Opaque list cursor: the sort it belongs to and the last note's (createdAt, id). A cursor that was
// changed by hand, or that comes from the other sort order, is refused with 400.

import { z } from 'zod';
import { ValidationError } from '../../core/index.js';
import type { Sort } from './notes.schemas.js';

export interface CursorPosition {
  createdAt: Date;
  id: string;
}

const Decoded = z.strictObject({ s: z.enum(['createdAt', '-createdAt']), c: z.iso.datetime(), i: z.uuid() });

export function encodeCursor(sort: Sort, last: CursorPosition): string {
  const json = JSON.stringify({ s: sort, c: last.createdAt.toISOString(), i: last.id });
  return Buffer.from(json, 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string, sort: Sort): CursorPosition {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    parsed = undefined;
  }
  const result = Decoded.safeParse(parsed);
  if (!result.success || result.data.s !== sort) {
    throw new ValidationError([{ field: 'query.cursor', issue: 'invalid_cursor' }]);
  }
  return { createdAt: new Date(result.data.c), id: result.data.i };
}
