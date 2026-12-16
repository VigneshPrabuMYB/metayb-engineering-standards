import { describe, expect, it } from 'vitest';
import type { Scope } from '../../auth/types.js';
import { NotFoundError } from '../../errors/errors.js';
import type { AuditLogger } from '../../logging/logger.js';
import { ScopedAccess } from '../scoped-access.js';

const alice = { id: 'alice', roles: ['user'] as const };
const admin = { id: 'admin-1', roles: ['admin'] as const };
const scope = (actor: Scope['actor'], grant: Scope['grant']): Scope => ({ actor, action: 'notes.get', grant });
const note = (id: string, ownerId: string) => ({ id, ownerId });

function setup() {
  const records: { event: string; fields: Record<string, unknown> }[] = [];
  const audit = {
    record: (event: string, fields: Record<string, unknown>) => records.push({ event, fields }),
  } as unknown as AuditLogger;
  return { access: new ScopedAccess(audit), records };
}

describe('ScopedAccess', () => {
  it('passes the owner filter to the query and returns the row', async () => {
    const { access, records } = setup();
    let where: unknown;
    const row = await access.one(scope(alice, 'own'), 'note', async (w) => ((where = w), note('n1', 'alice')));
    expect(where).toEqual({ ownerId: 'alice' });
    expect(row.id).toBe('n1');
    expect(records).toHaveLength(0);
  });

  it('turns a missing row into NotFoundError ("not found" = "not yours")', async () => {
    const { access } = setup();
    await expect(access.one(scope(alice, 'own'), 'note', async () => null)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("audits an any-grant read of someone else's record, not of the actor's own", async () => {
    const { access, records } = setup();
    await access.one(scope(admin, 'any'), 'note', async () => note('n1', 'alice'));
    await access.one(scope(admin, 'any'), 'note', async () => note('n2', 'admin-1'));
    expect(records).toEqual([
      {
        event: 'wider_access',
        fields: expect.objectContaining({ actorId: 'admin-1', grant: 'any', resource: 'note', ids: ['n1'], count: 1 }),
      },
    ]);
  });

  it('audits list access once per request, with ids only when the list is short', async () => {
    const { access, records } = setup();
    const many = Array.from({ length: 60 }, (_, i) => note(`n${i}`, 'alice'));
    await access.many(scope(admin, 'any'), 'note', async () => many);
    expect(records).toHaveLength(1);
    expect(records[0].fields).toEqual(expect.objectContaining({ count: 60 }));
    expect(records[0].fields).not.toHaveProperty('ids');
  });

  it('change(): zero rows changed is NotFoundError; wider writes are audited', async () => {
    const { access, records } = setup();
    await expect(access.change(scope(alice, 'own'), 'note', 'n9', async () => ({ count: 0 }))).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await access.change(scope(admin, 'any'), 'note', 'n1', async (w) => (expect(w).toEqual({}), { count: 1 }), 'alice');
    expect(records).toEqual([{ event: 'wider_access', fields: expect.objectContaining({ ids: ['n1'] }) }]);
  });
});
