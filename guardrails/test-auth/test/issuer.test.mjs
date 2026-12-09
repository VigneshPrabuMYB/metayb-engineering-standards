// Tests for the fake OIDC issuer. Run: npm test (standards repo).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createIssuer, SEEDED_USERS } = require('../issuer.cjs');

const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

async function withIssuer(fn) {
  const issuer = await createIssuer();
  try {
    await fn(issuer);
  } finally {
    await issuer.stop();
  }
}

function verifiesAgainst(jwks, token) {
  const [h, p, s] = token.split('.');
  const jwk = jwks.keys.find((k) => k.kid === decode(h).kid);
  if (!jwk) return false;
  return verify('sha256', Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'));
}

test('serves discovery and JWKS with the issuer URL', () =>
  withIssuer(async (issuer) => {
    const disco = await (await fetch(`${issuer.issuerUrl}/.well-known/openid-configuration`)).json();
    assert.equal(disco.issuer, issuer.issuerUrl);
    assert.equal(disco.jwks_uri, issuer.jwksUri);
    const jwks = await (await fetch(issuer.jwksUri)).json();
    assert.equal(jwks.keys.length, 1);
    assert.equal(jwks.keys[0].alg, 'RS256');
    assert.equal(jwks.keys[0].d, undefined, 'private part must never be published');
  }));

test('POST /token returns a verifiable RS256 token for a seeded user', () =>
  withIssuer(async (issuer) => {
    const res = await fetch(`${issuer.issuerUrl}/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'test-user-a' }),
    });
    assert.equal(res.status, 200);
    const { access_token: token, token_type: type } = await res.json();
    assert.equal(type, 'Bearer');
    const claims = decode(token.split('.')[1]);
    assert.equal(claims.sub, SEEDED_USERS['test-user-a'].sub);
    assert.deepEqual(claims.roles, ['user']);
    assert.equal(claims.iss, issuer.issuerUrl);
    assert.equal(claims.aud, 'metayb-api');
    assert.ok(claims.exp > claims.iat);
    const jwks = await (await fetch(issuer.jwksUri)).json();
    assert.ok(verifiesAgainst(jwks, token));
  }));

test('refuses unknown users', () =>
  withIssuer(async (issuer) => {
    const res = await fetch(`${issuer.issuerUrl}/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'someone-real' }),
    });
    assert.equal(res.status, 400);
    assert.throws(() => issuer.tokenFor('someone-real'), /Unknown test user/);
  }));

test('tokenFor overrides build negative-test tokens', () =>
  withIssuer(async (issuer) => {
    const jwks = await (await fetch(issuer.jwksUri)).json();
    const expired = decode(issuer.tokenFor('test-admin', { ttlSeconds: -60 }).split('.')[1]);
    assert.ok(expired.exp < Math.floor(Date.now() / 1000));
    assert.equal(decode(issuer.tokenFor('test-user-b', { audience: 'other' }).split('.')[1]).aud, 'other');
    assert.equal(verifiesAgainst(jwks, issuer.tokenFor('test-user-b', { foreignKey: true })), false);
  }));

test('refuses to start in production', async () => {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    await assert.rejects(createIssuer(), /must never run in production/);
  } finally {
    process.env.NODE_ENV = before;
  }
});
