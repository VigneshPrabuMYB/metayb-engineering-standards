// Shared set-up for the notes boundary tests: the real app (+ PostgreSQL), fresh callers per file,
// and clean-up of every note those callers created.

import { afterAll, beforeAll } from 'vitest';
import { type Actors, type AuthHeader, createTestApp, type TestApp } from '../../../../test/setup/test-app.js';

export interface NoteJson {
  id: string;
  title: string;
  body: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** The fields a note response has, and nothing else (APPLICATION.md, notes.get Response). */
export const NOTE_FIELDS = ['body', 'createdAt', 'id', 'title', 'updatedAt', 'version'];

export const UNKNOWN_ID = '00000000-0000-4000-8000-00000000dead';

export function useNotesApp(): { t: TestApp; who: Actors } {
  const ctx = {} as { t: TestApp; who: Actors };
  beforeAll(async () => {
    ctx.t = await createTestApp();
    ctx.who = ctx.t.actors();
  });
  afterAll(async () => {
    await ctx.t.db.note.deleteMany({ where: { ownerId: { in: Object.values(ctx.who.ids) } } });
    await ctx.t.close();
  });
  return ctx;
}

export async function createNote(t: TestApp, as: AuthHeader, body: object = { title: 'A note' }): Promise<NoteJson> {
  const res = await t.http().post('/v1/notes').set(as).send(body);
  if (res.status !== 201) throw new Error(`creating a note failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as NoteJson;
}

export const fieldsOf = (value: object) => Object.keys(value).sort();
