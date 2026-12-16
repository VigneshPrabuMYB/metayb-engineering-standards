import { describe, expect, it } from 'vitest';
import { createNote, fieldsOf, NOTE_FIELDS, useNotesApp } from './notes.fixture.js';

const ctx = useNotesApp();
const post = (body: unknown) =>
  ctx.t
    .http()
    .post('/v1/notes')
    .set(ctx.who.owner)
    .send(body as object);

describe('POST /v1/notes (notes.create)', () => {
  it('[notes.create][data-owner] the owner is always the caller; an ownerId in the body is refused', async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    const row = await ctx.t.db.note.findUniqueOrThrow({ where: { id: note.id } });
    expect(row.ownerId).toBe(ctx.who.ids.owner);
    const res = await post({ title: 'x', ownerId: ctx.who.ids.other });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'ownerId' }));
  });

  it('[notes.create][roles] users and admins may create notes of their own', async () => {
    await ctx.t.http().post('/v1/notes').set(ctx.who.owner).send({ title: 'by a user' }).expect(201);
    const res = await ctx.t.http().post('/v1/notes').set(ctx.who.admin).send({ title: 'by an admin' }).expect(201);
    const row = await ctx.t.db.note.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.ownerId).toBe(ctx.who.ids.admin);
  });

  it('[notes.create][inputs] title is required, 1-200 characters after trimming; body at most 10,000', async () => {
    for (const body of [{}, { title: '' }, { title: '   ' }, { title: 'x'.repeat(201) }, { title: 7 }]) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'title' }));
    }
    expect((await post({ title: 'x', body: 'y'.repeat(10_001) })).status).toBe(400);
    expect((await post({ title: 'x'.repeat(200), body: 'y'.repeat(10_000) })).status).toBe(201);
  });

  it('[notes.create][inputs] text with a NUL character is refused with 400, not stored or a 500', async () => {
    const res = await post({ title: 'ok', body: `a${String.fromCharCode(0)}b` });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'body', issue: 'invalid_character' }]);
  });

  it('[notes.create][inputs] unknown and read-only fields are refused, naming the field', async () => {
    for (const field of ['id', 'version', 'createdAt', 'updatedAt', 'deletedAt', 'colour']) {
      const res = await post({ title: 'x', [field]: 'value' });
      expect(res.status, field).toBe(400);
      expect(res.body.error.details).toContainEqual(expect.objectContaining({ field }));
    }
  });

  it('[notes.create][edge-cases] two identical requests create two notes', async () => {
    const first = await createNote(ctx.t, ctx.who.owner, { title: 'same' });
    const second = await createNote(ctx.t, ctx.who.owner, { title: 'same' });
    expect(second.id).not.toBe(first.id);
  });

  it('[notes.create][response] 201 with the note: version 1, ISO dates, empty body by default, no owner', async () => {
    const res = await post({ title: '  Shopping  ' }).expect(201);
    expect(fieldsOf(res.body)).toEqual(NOTE_FIELDS);
    expect(res.body).toMatchObject({ title: 'Shopping', body: '', version: 1 });
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
    expect(res.body.updatedAt).toBe(res.body.createdAt);
  });

  it('[notes.create][db-schema] the database itself refuses titles and bodies outside the limits', async () => {
    const insert = (title: string, body = '') =>
      ctx.t.db.note.create({ data: { ownerId: ctx.who.ids.owner, title, body } });
    await expect(insert('   ')).rejects.toThrow();
    await expect(insert('x'.repeat(201))).rejects.toThrow();
    await expect(insert('x', 'y'.repeat(10_001))).rejects.toThrow();
    const ok = await insert('fits');
    expect(ok.version).toBe(1);
    expect(ok.deletedAt).toBeNull();
  });
});
