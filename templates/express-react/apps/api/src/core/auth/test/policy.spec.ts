import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError } from '../../errors/errors.js';
import { Authorizer, definePolicy, inScope, ownerFilter, PolicyRegistry } from '../policy.js';
import type { Actor, Role } from '../types.js';

const actor = (id: string, roles: Role[], tenantId?: string): Actor => ({
  id,
  roles,
  ...(tenantId ? { tenantId } : {}),
});
const alice = actor('a', ['user'], 't1');
const admin = actor('admin-1', ['admin'], 't1');

function authorizerWith(rows: Parameters<typeof definePolicy>[0]): Authorizer {
  const registry = new PolicyRegistry();
  registry.add(definePolicy(rows));
  return new Authorizer(registry);
}

describe('definePolicy', () => {
  it('accepts API ids, known roles and grants', () => {
    expect(definePolicy({ 'notes.get': { user: 'own', admin: 'any' } }).rows['notes.get']).toEqual({
      user: 'own',
      admin: 'any',
    });
  });

  it('rejects an action that is not an API id', () => {
    expect(() => definePolicy({ readNotes: { user: 'own' } })).toThrow(/API id/);
  });

  it('rejects unknown roles and grants', () => {
    expect(() => definePolicy({ 'notes.get': { superuser: 'any' } as never })).toThrow(/unknown role/);
    expect(() => definePolicy({ 'notes.get': { user: 'everything' } as never })).toThrow(/unknown grant/);
  });
});

describe('PolicyRegistry', () => {
  it('refuses the same action twice', () => {
    const registry = new PolicyRegistry();
    registry.add(definePolicy({ 'notes.get': { user: 'own' } }));
    expect(() => registry.add(definePolicy({ 'notes.get': { admin: 'any' } }))).toThrow(/defined twice/);
  });

  it('knows which actions have a row', () => {
    const registry = new PolicyRegistry();
    registry.add(definePolicy({ 'notes.get': { user: 'own' } }));
    expect(registry.has('notes.get')).toBe(true);
    expect(registry.has('notes.delete')).toBe(false);
  });
});

describe('Authorizer.authorize', () => {
  const authorizer = authorizerWith({
    'notes.get': { user: 'own', admin: 'any' },
    'notes.create': { user: 'own' },
    'reports.list': { user: 'tenant' },
  });

  it('grants the widest grant among the actor roles', () => {
    expect(authorizer.authorize(actor('x', ['user', 'admin']), 'notes.get').grant).toBe('any');
    expect(authorizer.authorize(alice, 'notes.get').grant).toBe('own');
  });

  it('denies by default: a role without an entry gets ForbiddenError (403)', () => {
    expect(() => authorizer.authorize(admin, 'notes.create')).toThrow(ForbiddenError);
    expect(() => authorizer.authorize(actor('n', []), 'notes.get')).toThrow(ForbiddenError);
  });

  it('treats an action without a policy row as a bug, not as access', () => {
    expect(() => authorizer.authorize(alice, 'notes.delete')).toThrow(/No policy row/);
  });

  it('does not grant tenant access to an actor without a tenant', () => {
    expect(authorizer.authorize(alice, 'reports.list').grant).toBe('tenant');
    expect(() => authorizer.authorize(actor('b', ['user']), 'reports.list')).toThrow(ForbiddenError);
  });

  it('returns NotFoundError (404) for a record outside the scope', () => {
    expect(() => authorizer.authorize(alice, 'notes.get', { ownerId: 'someone-else' })).toThrow(NotFoundError);
    expect(authorizer.authorize(alice, 'notes.get', { ownerId: 'a' }).grant).toBe('own');
    expect(authorizer.authorize(admin, 'notes.get', { ownerId: 'someone-else' }).grant).toBe('any');
  });

  it('returns a frozen scope', () => {
    expect(Object.isFrozen(authorizer.authorize(alice, 'notes.get'))).toBe(true);
  });
});

describe('ownerFilter and inScope', () => {
  const scope = (grant: 'own' | 'tenant' | 'any') => ({ actor: alice, action: 'notes.get', grant });

  it('filters by owner, tenant or nothing', () => {
    expect(ownerFilter(scope('own'))).toEqual({ ownerId: 'a' });
    expect(ownerFilter(scope('tenant'))).toEqual({ tenantId: 't1' });
    expect(ownerFilter(scope('any'))).toEqual({});
  });

  it('checks a loaded record against the scope', () => {
    expect(inScope(scope('own'), { ownerId: 'a' })).toBe(true);
    expect(inScope(scope('own'), { ownerId: 'b' })).toBe(false);
    expect(inScope(scope('tenant'), { ownerId: 'b', tenantId: 't1' })).toBe(true);
    expect(inScope(scope('tenant'), { ownerId: 'b', tenantId: 't2' })).toBe(false);
    expect(inScope(scope('any'), { ownerId: 'b' })).toBe(true);
  });
});
