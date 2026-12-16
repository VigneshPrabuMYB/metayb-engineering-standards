import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createIssuer, type FakeIssuer, SEEDED_USERS } from '../../../../../../test-auth/issuer.cjs';
import { UnauthenticatedError } from '../../errors/errors.js';
import { bearerToken, hasValidLogin } from '../login.js';
import { actorFrom, OidcJwtVerifier } from '../token-verifier.js';

const CLAIMS = { rolesClaim: 'roles', userIdClaim: 'oid' };

describe('OidcJwtVerifier', () => {
  let issuer: FakeIssuer;
  let verifier: OidcJwtVerifier;

  beforeAll(async () => {
    issuer = await createIssuer();
    verifier = new OidcJwtVerifier({ issuer: issuer.issuerUrl, audience: issuer.audience, ...CLAIMS });
  });
  afterAll(() => issuer.stop());

  it('turns a valid token into an actor whose id is the oid claim (decided 2026-12-14)', async () => {
    const actor = await verifier.verify(issuer.tokenFor('test-user-a'));
    expect(actor).toEqual({ id: SEEDED_USERS['test-user-a'].oid, roles: ['user'] });
  });

  it.each([
    ['an expired token', { ttlSeconds: -120 }],
    ['the wrong audience', { audience: 'another-api' }],
    ['the wrong issuer', { issuer: 'http://evil.example' }],
    ['a signature from an unknown key', { foreignKey: true }],
  ])('rejects %s with UnauthenticatedError', async (_name, overrides) => {
    await expect(verifier.verify(issuer.tokenFor('test-user-a', overrides))).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it('rejects an unsigned (alg none) token', async () => {
    const [, payload] = issuer.tokenFor('test-admin').split('.');
    const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${payload}.`;
    await expect(verifier.verify(unsigned)).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it('rejects garbage', async () => {
    await expect(verifier.verify('not.a.token')).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it('hasValidLogin answers true only for a request with a valid bearer token', async () => {
    const check = hasValidLogin(verifier);
    await expect(check(`Bearer ${issuer.tokenFor('test-user-a')}`)).resolves.toBe(true);
    await expect(check(`Bearer ${issuer.tokenFor('test-user-a', { ttlSeconds: -120 })}`)).resolves.toBe(false);
    await expect(check(undefined)).resolves.toBe(false);
  });
});

describe('actorFrom', () => {
  it('keeps only known roles and reads a space-separated roles claim', () => {
    expect(actorFrom({ oid: 'u1', roles: ['user', 'root'] }, CLAIMS).roles).toEqual(['user']);
    expect(actorFrom({ oid: 'u1', scope: 'admin user' }, { ...CLAIMS, rolesClaim: 'scope' }).roles).toEqual([
      'admin',
      'user',
    ]);
  });

  it('reads the tenant claim when present', () => {
    expect(actorFrom({ oid: 'u1', roles: [], tenant_id: 't9' }, CLAIMS).tenantId).toBe('t9');
  });

  it('takes the id from the configured claim, never from email', () => {
    expect(actorFrom({ sub: 's1', oid: 'o1' }, CLAIMS).id).toBe('o1');
    expect(actorFrom({ sub: 's1', oid: 'o1' }, { ...CLAIMS, userIdClaim: 'sub' }).id).toBe('s1');
    expect(() => actorFrom({ sub: 's1', email: 'a@example.com' }, CLAIMS)).toThrow(UnauthenticatedError);
  });
});

describe('bearerToken', () => {
  it('accepts only "Bearer <jwt>"', () => {
    expect(bearerToken('Bearer aaa.bbb.ccc')).toBe('aaa.bbb.ccc');
    expect(bearerToken('bearer aaa.bbb.ccc')).toBeUndefined();
    expect(bearerToken('Basic dXNlcjpwYXNz')).toBeUndefined();
    expect(bearerToken('Bearer aaa.bbb')).toBeUndefined();
    expect(bearerToken(undefined)).toBeUndefined();
  });
});
