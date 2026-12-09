import { createIssuer, type FakeIssuer, SEEDED_USERS } from '../../../../test-auth/issuer.cjs';
import { UnauthenticatedError } from '../../errors/errors';
import { bearerToken } from '../access.guard';
import { actorFrom, OidcJwtVerifier } from '../token-verifier';

describe('OidcJwtVerifier', () => {
  let issuer: FakeIssuer;
  let verifier: OidcJwtVerifier;

  beforeAll(async () => {
    issuer = await createIssuer();
    verifier = new OidcJwtVerifier({ issuer: issuer.issuerUrl, audience: issuer.audience, rolesClaim: 'roles' });
  });
  afterAll(() => issuer.stop());

  it('turns a valid token into an actor (JWKS found through discovery)', async () => {
    const actor = await verifier.verify(issuer.tokenFor('test-user-a'));
    expect(actor).toEqual({ id: SEEDED_USERS['test-user-a'].sub, roles: ['user'] });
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
});

describe('actorFrom', () => {
  it('keeps only known roles and reads a space-separated roles claim', () => {
    expect(actorFrom({ sub: 'u1', roles: ['user', 'root'] }, 'roles').roles).toEqual(['user']);
    expect(actorFrom({ sub: 'u1', scope: 'admin user' }, 'scope').roles).toEqual(['admin', 'user']);
  });

  it('reads the tenant claim when present', () => {
    expect(actorFrom({ sub: 'u1', roles: [], tenant_id: 't9' }, 'roles').tenantId).toBe('t9');
  });

  it('requires a subject', () => {
    expect(() => actorFrom({ roles: ['user'] }, 'roles')).toThrow(UnauthenticatedError);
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
