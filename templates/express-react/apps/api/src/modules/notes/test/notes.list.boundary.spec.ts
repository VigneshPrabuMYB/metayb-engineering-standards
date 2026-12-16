import { describe, expect, it } from 'vitest';
import type { AuthHeader } from '../../../../test/setup/test-app.js';
import { createNote, fieldsOf, NOTE_FIELDS, type NoteJson, useNotesApp } from './notes.fixture.js';

const ctx = useNotesApp();
const list = (query = '', as: AuthHeader = ctx.who.owner) => ctx.t.http().get(`/v1/notes${query}`).set(as);

async function allPages(as: AuthHeader, limit: number, sort = '-createdAt'): Promise<NoteJson[]> {
  const seen: NoteJson[] = [];
  let cursor: string | null = null;
  do {
    const res: { body: { data: NoteJson[]; page: { nextCursor: string | null } } } = await list(
      `?limit=${limit}&sort=${sort}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      as,
    ).expect(200);
    seen.push(...res.body.data);
    cursor = res.body.page.nextCursor;
  } while (cursor);
  return seen;
}

describe('GET /v1/notes (notes.list) · who may do it', () => {
  it("[notes.list][data-owner] a user lists only their own notes, never another user's", async () => {
    const mine = await createNote(ctx.t, ctx.who.owner);
    const ids = (await list('?limit=100', ctx.who.other).expect(200)).body.data.map((n: NoteJson) => n.id);
    expect(ids).not.toContain(mine.id);
    expect((await list()).body.data.map((n: NoteJson) => n.id)).toContain(mine.id);
  });

  it("[notes.list][roles] an admin may list other users' notes for support", async () => {
    const note = await createNote(ctx.t, ctx.who.owner, { title: 'visible to support' });
    const ids = (await list('?limit=100', ctx.who.admin).expect(200)).body.data.map((n: NoteJson) => n.id);
    expect(ids).toContain(note.id);
  });
});

describe('GET /v1/notes (notes.list) · inputs, paging and shape', () => {
  it('[notes.list][inputs] limit 1-100, sort createdAt or -createdAt, cursor at most 200 characters; nothing else', async () => {
    for (const query of [
      '?limit=0',
      '?limit=101',
      '?limit=abc',
      '?sort=title',
      '?owner=x',
      `?cursor=${'a'.repeat(201)}`,
    ]) {
      expect((await list(query)).status, query).toBe(400);
    }
    expect((await list('?limit=100&sort=createdAt')).status).toBe(200);
  });

  it('[notes.list][edge-cases] no notes gives an empty page; a tampered cursor or one from another sort is 400', async () => {
    const fresh = ctx.t.actors();
    expect((await list('', fresh.owner).expect(200)).body).toEqual({ data: [], page: { limit: 20, nextCursor: null } });
    expect((await list('?cursor=bm90LWEtY3Vyc29y')).status).toBe(400);
    for (let i = 0; i < 3; i += 1) await createNote(ctx.t, fresh.owner, { title: `n${i}` });
    const page = (await list('?limit=1&sort=-createdAt', fresh.owner).expect(200)).body.page;
    expect(
      (await list(`?limit=1&sort=createdAt&cursor=${encodeURIComponent(page.nextCursor)}`, fresh.owner)).status,
    ).toBe(400);
    await ctx.t.db.note.deleteMany({ where: { ownerId: fresh.ids.owner } });
  });

  it('[notes.list][edge-cases] paging returns every note exactly once, in order, even with equal timestamps', async () => {
    const fresh = ctx.t.actors();
    const at = new Date('2026-01-01T00:00:00.000Z');
    await ctx.t.db.note.createMany({
      data: [1, 2, 3, 4, 5].map((n) => ({ ownerId: fresh.ids.owner, title: `same time ${n}`, createdAt: at })),
    });
    await createNote(ctx.t, fresh.owner, { title: 'newest' });
    const desc = await allPages(fresh.owner, 2);
    expect(desc).toHaveLength(6);
    expect(new Set(desc.map((n) => n.id)).size).toBe(6);
    expect(desc[0]?.title).toBe('newest');
    const asc = await allPages(fresh.owner, 4, 'createdAt');
    expect(asc.map((n) => n.id)).toEqual([...desc].reverse().map((n) => n.id));
    await ctx.t.db.note.deleteMany({ where: { ownerId: fresh.ids.owner } });
  });

  it('[notes.list][edge-cases] deleted notes are never listed', async () => {
    const note = await createNote(ctx.t, ctx.who.owner);
    await ctx.t.http().delete(`/v1/notes/${note.id}`).set(ctx.who.owner).expect(204);
    expect((await list('?limit=100')).body.data.map((n: NoteJson) => n.id)).not.toContain(note.id);
  });

  it('[notes.list][response] an envelope of data and page; each note has the note fields only', async () => {
    await createNote(ctx.t, ctx.who.owner);
    const res: { body: { data: NoteJson[]; page: { nextCursor: string | null } } } = await list('?limit=5').expect(200);
    expect(fieldsOf(res.body)).toEqual(['data', 'page']);
    expect(fieldsOf(res.body.page)).toEqual(['limit', 'nextCursor']);
    for (const note of res.body.data) expect(fieldsOf(note)).toEqual(NOTE_FIELDS);
  });

  it('[notes.list][db-schema] the list query has an index on (owner_id, created_at, id)', async () => {
    const rows = await ctx.t.db.$queryRaw<
      { indexdef: string }[]
    >`SELECT indexdef FROM pg_indexes WHERE tablename = 'notes'`;
    expect(rows.map((r) => r.indexdef).join('\n')).toMatch(/\(owner_id, created_at, id\)/);
  });
});
