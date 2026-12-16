// All database access for notes. Every method takes the caller's Scope first and runs through
// ScopedAccess, so the owner filter is never built by hand and "not yours" is "not found".

import type { CoreServices, Scope } from '../../core/index.js';
import type { CursorPosition } from './notes.cursor.js';
import type { Sort } from './notes.schemas.js';

export interface NoteRow {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const COLUMNS = { id: true, ownerId: true, title: true, body: true, version: true, createdAt: true, updatedAt: true };

export interface ListPage {
  limit: number;
  sort: Sort;
  after?: CursorPosition | undefined;
}

function afterFilter(sort: Sort, after: CursorPosition) {
  const op = sort === 'createdAt' ? 'gt' : 'lt';
  return { OR: [{ createdAt: { [op]: after.createdAt } }, { createdAt: after.createdAt, id: { [op]: after.id } }] };
}

export function notesRepository({ access, ...services }: Pick<CoreServices, 'access' | 'db'>) {
  const db = () => services.db;
  return {
    /** One page plus one extra row, so the service knows whether there is a next page. */
    list(scope: Scope, { limit, sort, after }: ListPage): Promise<NoteRow[]> {
      const dir = sort === 'createdAt' ? 'asc' : 'desc';
      return access.many(scope, 'note', (where) =>
        db().note.findMany({
          select: COLUMNS,
          where: { deletedAt: null, ...where, ...(after ? afterFilter(sort, after) : {}) },
          orderBy: [{ createdAt: dir }, { id: dir }],
          take: limit + 1,
        }),
      );
    },

    find(scope: Scope, id: string): Promise<NoteRow> {
      return access.one(scope, 'note', (where) =>
        db().note.findFirst({ select: COLUMNS, where: { id, deletedAt: null, ...where } }),
      );
    },

    /** The owner is always the caller. */
    create(scope: Scope, data: { title: string; body: string }): Promise<NoteRow> {
      return db().note.create({ select: COLUMNS, data: { ...data, ownerId: scope.actor.id } });
    },

    /** Changes the note only if it still has `version`; NotFoundError otherwise. */
    updateIfVersion(scope: Scope, id: string, version: number, changes: { title?: string; body?: string }) {
      return access.change(scope, 'note', id, (where) =>
        db().note.updateMany({
          where: { id, version, deletedAt: null, ...where },
          data: { ...changes, version: { increment: 1 } },
        }),
      );
    },

    softDelete(scope: Scope, id: string) {
      return access.change(scope, 'note', id, (where) =>
        db().note.updateMany({ where: { id, deletedAt: null, ...where }, data: { deletedAt: new Date() } }),
      );
    },
  };
}

export type NotesRepository = ReturnType<typeof notesRepository>;
