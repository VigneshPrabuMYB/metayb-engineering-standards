import { describe, expect, it } from 'vitest';
import { createNote, fieldsOf, NOTE_FIELDS, UNKNOWN_ID, useNotesApp } from './notes.fixture.js';

const ctx = useNotesApp();
const get = (id: string, as = ctx.who.owner) => ctx.t.http().get(`/v1/notes/${id}`).set(as);

describe('GET /v1/notes/:id (notes.get)', () => {
  it("[notes.get][data-owner] another user's note answers exactly like an unknown one (404)", async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    const notYours = await get(note.id, ctx.who.other);
    const unknown = await get(UNKNOWN_ID, ctx.who.other);
    expect(notYours.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(notYours.body.error.code).toBe(unknown.body.error.code);
    expect(notYours.body.error.message).toBe(unknown.body.error.message);
  });

  it("[notes.get][roles] the owner reads their note; an admin may read another user's note for support", async () => {
    const note = await createNote(ctx.t, ctx.who.owner, { title: 'help me' });
    expect((await get(note.id)).body.title).toBe('help me');
    expect((await get(note.id, ctx.who.admin)).status).toBe(200);
  });

  it('[notes.get][inputs] a malformed ID or an unknown query parameter is refused with 400', async () => {
    expect((await get('not-a-uuid')).status).toBe(400);
    const note = await createNote(ctx.t, ctx.who.owner);
    expect((await ctx.t.http().get(`/v1/notes/${note.id}?expand=owner`).set(ctx.who.owner)).status).toBe(400);
  });

  it('[notes.get][edge-cases] an unknown or deleted note is 404', async () => {
    expect((await get(UNKNOWN_ID)).status).toBe(404);
    const note = await createNote(ctx.t, ctx.who.owner);
    await ctx.t.http().delete(`/v1/notes/${note.id}`).set(ctx.who.owner).expect(204);
    expect((await get(note.id)).status).toBe(404);
  });

  it('[notes.get][response] returns the note fields only: never the owner or the deletion marker', async () => {
    const note = await createNote(ctx.t, ctx.who.owner, { title: 'T', body: 'B' });
    const res = await get(note.id).expect(200);
    expect(fieldsOf(res.body)).toEqual(NOTE_FIELDS);
    expect(res.body).toEqual(note);
  });
});
