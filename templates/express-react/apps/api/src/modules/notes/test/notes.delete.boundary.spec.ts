import { describe, expect, it } from 'vitest';
import type { AuthHeader } from '../../../../test/setup/test-app.js';
import { createNote, type NoteJson, UNKNOWN_ID, useNotesApp } from './notes.fixture.js';

const ctx = useNotesApp();
const del = (id: string, as: AuthHeader = ctx.who.owner) => ctx.t.http().delete(`/v1/notes/${id}`).set(as);

describe('DELETE /v1/notes/:id (notes.delete)', () => {
  it("[notes.delete][data-owner] another user's note is 404 and is not deleted", async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    expect((await del(note.id, ctx.who.other)).status).toBe(404);
    expect((await ctx.t.http().get(`/v1/notes/${note.id}`).set(ctx.who.owner)).status).toBe(200);
  });

  it("[notes.delete][roles] the owner may delete; an admin may not delete another user's note", async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    expect((await del(note.id, ctx.who.admin)).status).toBe(404);
    expect((await del(note.id)).status).toBe(204);
  });

  it('[notes.delete][inputs] a malformed ID, a query parameter or a body is refused with 400', async () => {
    expect((await del('not-a-uuid')).status).toBe(400);
    const note = await createNote(ctx.t, ctx.who.owner);
    expect((await ctx.t.http().delete(`/v1/notes/${note.id}?hard=true`).set(ctx.who.owner)).status).toBe(400);
    expect((await del(note.id).send({ reason: 'x' })).status).toBe(400);
  });

  it('[notes.delete][edge-cases] deleting twice is 404 the second time; the note is gone from get and list', async () => {
    expect((await del(UNKNOWN_ID)).status).toBe(404);
    const note = await createNote(ctx.t, ctx.who.owner);
    await del(note.id).expect(204);
    expect((await del(note.id)).status).toBe(404);
    expect((await ctx.t.http().get(`/v1/notes/${note.id}`).set(ctx.who.owner)).status).toBe(404);
    const listed = (await ctx.t.http().get('/v1/notes?limit=100').set(ctx.who.owner)).body.data as NoteJson[];
    expect(listed.map((n) => n.id)).not.toContain(note.id);
  });

  it('[notes.delete][response] 204 with no body', async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    const res = await del(note.id).expect(204);
    expect(res.text).toBe('');
  });

  it('[notes.delete][db-schema] a soft delete: the row stays, with deleted_at set', async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    await del(note.id).expect(204);
    const row = await ctx.t.db.note.findUniqueOrThrow({ where: { id: note.id } });
    expect(row.deletedAt).toBeInstanceOf(Date);
  });
});
