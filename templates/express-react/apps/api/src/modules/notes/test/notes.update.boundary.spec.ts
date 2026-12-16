import { describe, expect, it } from 'vitest';
import type { AuthHeader } from '../../../../test/setup/test-app.js';
import { createNote, fieldsOf, NOTE_FIELDS, UNKNOWN_ID, useNotesApp } from './notes.fixture.js';

const ctx = useNotesApp();
const patch = (id: string, body: object, as: AuthHeader = ctx.who.owner) =>
  ctx.t.http().patch(`/v1/notes/${id}`).set(as).send(body);
const stored = (id: string) => ctx.t.db.note.findUniqueOrThrow({ where: { id } });

describe('PATCH /v1/notes/:id (notes.update) · who may do it', () => {
  it("[notes.update][data-owner] another user's note is 404 and stays unchanged", async () => {
    const note = await createNote(ctx.t, ctx.who.owner, { title: 'mine' });
    expect((await patch(note.id, { version: 1, title: 'stolen' }, ctx.who.other)).status).toBe(404);
    expect((await stored(note.id)).title).toBe('mine');
  });

  it("[notes.update][roles] admins change only their own notes: another user's note is 404 for them", async () => {
    const note = await createNote(ctx.t, ctx.who.owner, { title: 'mine' });
    expect((await patch(note.id, { version: 1, title: 'support edit' }, ctx.who.admin)).status).toBe(404);
    const own = await createNote(ctx.t, ctx.who.admin, { title: 'admin note' });
    expect((await patch(own.id, { version: 1, title: 'edited' }, ctx.who.admin)).status).toBe(200);
  });
});

describe('PATCH /v1/notes/:id (notes.update) · inputs, conflicts and shape', () => {
  it('[notes.update][inputs] version is required with at least one change; limits as on create; no other fields', async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    const bad = [
      { title: 'no version' },
      { version: 1 },
      { version: 0, title: 'x' },
      { version: 1, title: ' ' },
      { version: 1, title: 'x'.repeat(201) },
    ];
    for (const body of bad) expect((await patch(note.id, body)).status, JSON.stringify(body)).toBe(400);
    for (const field of ['ownerId', 'id', 'createdAt', 'deletedAt', 'pinned']) {
      const res = await patch(note.id, { version: 1, title: 'x', [field]: 'v' });
      expect(res.status, field).toBe(400);
      expect(res.body.error.details).toContainEqual(expect.objectContaining({ field }));
    }
    expect((await patch('not-a-uuid', { version: 1, title: 'x' })).status).toBe(400);
  });

  it('[notes.update][edge-cases] a stale version is 409 version_conflict and changes nothing', async () => {
    const note = await createNote(ctx.t, ctx.who.owner, { title: 'v1' });
    await patch(note.id, { version: 1, title: 'first save' }).expect(200);
    const second = await patch(note.id, { version: 1, title: 'second save' });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('version_conflict');
    expect(await stored(note.id)).toMatchObject({ title: 'first save', version: 2 });
  });

  it('[notes.update][edge-cases] an unknown or deleted note is 404', async () => {
    expect((await patch(UNKNOWN_ID, { version: 1, title: 'x' })).status).toBe(404);
    const note = await createNote(ctx.t, ctx.who.owner);
    await ctx.t.http().delete(`/v1/notes/${note.id}`).set(ctx.who.owner).expect(204);
    expect((await patch(note.id, { version: 1, title: 'x' })).status).toBe(404);
  });

  it('[notes.update][response] 200 with the updated note; version one higher, other fields kept', async () => {
    const note = await createNote(ctx.t, ctx.who.owner, { title: 'T', body: 'keep me' });
    const res = await patch(note.id, { version: 1, title: '  New title ' }).expect(200);
    expect(fieldsOf(res.body)).toEqual(NOTE_FIELDS);
    expect(res.body).toMatchObject({
      id: note.id,
      title: 'New title',
      body: 'keep me',
      version: 2,
      createdAt: note.createdAt,
    });
    expect(Date.parse(res.body.updatedAt)).toBeGreaterThanOrEqual(Date.parse(note.updatedAt));
  });

  it('[notes.update][db-schema] the database refuses a version below 1 and an over-long body', async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    await expect(ctx.t.db.note.update({ where: { id: note.id }, data: { version: 0 } })).rejects.toThrow();
    await expect(
      ctx.t.db.note.update({ where: { id: note.id }, data: { body: 'y'.repeat(10_001) } }),
    ).rejects.toThrow();
  });
});
