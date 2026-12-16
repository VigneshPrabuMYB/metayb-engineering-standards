// notes: the template's worked example (APPLICATION.md, Notes). Routes are data; core runs login,
// the policy below, and input validation before each handler.

import { defineFeature, route } from '../../core/index.js';
import { notesRepository } from './notes.repository.js';
import { CreateNote, ListQuery, NoteId, UpdateNote } from './notes.schemas.js';
import { notesService } from './notes.service.js';

export const notesFeature = defineFeature({
  name: 'notes',
  // Users manage their own notes; admins may read any note for support, but change only their own.
  policy: {
    'notes.list': { user: 'own', admin: 'any' },
    'notes.get': { user: 'own', admin: 'any' },
    'notes.create': { user: 'own', admin: 'own' },
    'notes.update': { user: 'own', admin: 'own' },
    'notes.delete': { user: 'own', admin: 'own' },
  },
  routes: (services) => {
    const notes = notesService(notesRepository(services));
    return [
      route({
        method: 'GET',
        path: '/notes',
        action: 'notes.list',
        query: ListQuery,
        handler: ({ query }, { scope }) => notes.list(scope, query),
      }),
      route({
        method: 'GET',
        path: '/notes/:id',
        action: 'notes.get',
        params: NoteId,
        handler: ({ params }, { scope }) => notes.get(scope, params.id),
      }),
      route({
        method: 'POST',
        path: '/notes',
        action: 'notes.create',
        body: CreateNote,
        handler: ({ body }, { scope }) => notes.create(scope, body),
      }),
      route({
        method: 'PATCH',
        path: '/notes/:id',
        action: 'notes.update',
        params: NoteId,
        body: UpdateNote,
        handler: ({ params, body }, { scope }) => notes.update(scope, params.id, body),
      }),
      route({
        method: 'DELETE',
        path: '/notes/:id',
        action: 'notes.delete',
        params: NoteId,
        handler: ({ params }, { scope }) => notes.remove(scope, params.id),
      }),
    ];
  },
});
