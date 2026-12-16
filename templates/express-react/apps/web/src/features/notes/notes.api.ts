// The notes API as this page uses it (APPLICATION.md, Notes). Every response is checked against
// these schemas before the page uses it: a field the API should never send (such as ownerId) fails.

import { z } from 'zod';
import type { ApiClient } from '../../core';

export const Note = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  version: z.number().int().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Note = z.infer<typeof Note>;

const NotesPage = z.strictObject({
  data: z.array(Note),
  page: z.strictObject({ limit: z.number().int(), nextCursor: z.string().nullable() }),
});

export interface NoteChanges {
  version: number;
  title?: string;
  body?: string;
}

export function notesApi(api: ApiClient) {
  const one = (id: string) => `/v1/notes/${encodeURIComponent(id)}`;
  return {
    list: (cursor?: string) =>
      api.request('GET', cursor ? `/v1/notes?cursor=${encodeURIComponent(cursor)}` : '/v1/notes', {
        schema: NotesPage,
      }),
    create: (input: { title: string; body: string }) => api.request('POST', '/v1/notes', { schema: Note, body: input }),
    update: (id: string, changes: NoteChanges) => api.request('PATCH', one(id), { schema: Note, body: changes }),
    remove: (id: string) => api.request('DELETE', one(id), { schema: z.undefined() }),
  };
}

export type NotesApi = ReturnType<typeof notesApi>;
