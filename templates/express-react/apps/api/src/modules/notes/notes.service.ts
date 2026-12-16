// Business rules for notes: paging, the version check, and what a note looks like to callers.
// No role checks or ID comparisons here: the policy and the repository's scope decide access.

import { ConflictError, NotFoundError, type Scope } from '../../core/index.js';
import { decodeCursor, encodeCursor } from './notes.cursor.js';
import type { NoteRow, NotesRepository } from './notes.repository.js';
import type { CreateInput, ListInput, NoteView, UpdateInput } from './notes.schemas.js';

export function toView(row: NoteRow): NoteView {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function notesService(repository: NotesRepository) {
  return {
    async list(scope: Scope, { limit, sort, cursor }: ListInput) {
      const after = cursor ? decodeCursor(cursor, sort) : undefined;
      const rows = await repository.list(scope, { limit, sort, after });
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const nextCursor = rows.length > limit && last ? encodeCursor(sort, last) : null;
      return { data: page.map(toView), page: { limit, nextCursor } };
    },

    async get(scope: Scope, id: string): Promise<NoteView> {
      return toView(await repository.find(scope, id));
    },

    async create(scope: Scope, input: CreateInput): Promise<NoteView> {
      return toView(await repository.create(scope, input));
    },

    /** Refuses to overwrite a newer change: the caller must send the version it read (409 otherwise). */
    async update(scope: Scope, id: string, { version, ...changes }: UpdateInput): Promise<NoteView> {
      const current = await repository.find(scope, id);
      if (current.version !== version) throw new ConflictError('version_conflict');
      try {
        await repository.updateIfVersion(scope, id, version, changes);
      } catch (error) {
        // Changed or deleted by someone else between the read and the write.
        if (error instanceof NotFoundError) throw new ConflictError('version_conflict', { cause: error });
        throw error;
      }
      return toView(await repository.find(scope, id));
    },

    async remove(scope: Scope, id: string): Promise<void> {
      await repository.softDelete(scope, id);
    },
  };
}
