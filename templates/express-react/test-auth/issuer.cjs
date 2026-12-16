'use strict';
// Fake OIDC token issuer for LOCAL DEVELOPMENT AND TESTS ONLY. Never deploy it.
// Zero dependencies (Node.js only, Windows + macOS + Linux containers).
//
// It signs RS256 JWTs for three seeded users and serves the standard discovery and JWKS
// endpoints, so src/core/auth verifies its tokens exactly as it would a real provider's
// (Entra ID, Keycloak, ...). A new key pair is generated at every start: nothing secret
// is stored in the repo.
//
//   GET  /.well-known/openid-configuration
//   GET  /jwks
//   POST /token   body {"username":"test-user-a"}  ->  {"access_token": "...", "token_type": "Bearer", "expires_in": 900}

const { createServer } = require('node:http');
const { generateKeyPairSync, randomUUID, sign } = require('node:crypto');

// oid: the stable user ID the API uses (AUTH_USER_ID_CLAIM, default oid, like Microsoft Entra ID).
// sub: differs per app with Entra, so it is deliberately different here.
const SEEDED_USERS = Object.freeze({
  'test-user-a': Object.freeze({ oid: '00000000-0000-4000-8000-0000000000a1', sub: 'sub-test-user-a', roles: ['user'] }),
  'test-user-b': Object.freeze({ oid: '00000000-0000-4000-8000-0000000000b2', sub: 'sub-test-user-b', roles: ['user'] }),
  'test-admin': Object.freeze({ oid: '00000000-0000-4000-8000-0000000000ad', sub: 'sub-test-admin', roles: ['admin'] }),
});

const DEFAULT_AUDIENCE = 'metayb-api';
const DEFAULT_TTL_SECONDS = 900;

const b64url = (input) => Buffer.from(input).toString('base64url');

function newKey() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = randomUUID();
  return { kid, privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } };
}

function signJwt(key, payload) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: key.kid }));
  const body = b64url(JSON.stringify(payload));
  const signature = sign('sha256', Buffer.from(`${header}.${body}`), key.privateKey).toString('base64url');
  return `${header}.${body}.${signature}`;
}

function refuseInProduction() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('test-auth is a fake login service for local development and tests; it must never run in production.');
  }
}

// options: { port = 0, host = '127.0.0.1', issuerUrl, audience, ttlSeconds }
// returns: { issuerUrl, jwksUri, audience, tokenFor(username, overrides), stop() }
async function createIssuer(options = {}) {
  refuseInProduction();
  const key = newKey();
  const foreignKey = newKey(); // never published: signs "invalid signature" test tokens
  const audience = options.audience ?? DEFAULT_AUDIENCE;
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  let issuerUrl = options.issuerUrl;

  // overrides: { ttlSeconds, audience, issuer, roles, claims, foreignKey }
  function tokenFor(username, overrides = {}) {
    const user = SEEDED_USERS[username];
    if (!user) throw new Error(`Unknown test user "${username}". Use one of: ${Object.keys(SEEDED_USERS).join(', ')}`);
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: overrides.issuer ?? issuerUrl,
      aud: overrides.audience ?? audience,
      sub: user.sub,
      oid: user.oid,
      preferred_username: username,
      roles: overrides.roles ?? user.roles,
      iat: now,
      exp: now + (overrides.ttlSeconds ?? ttlSeconds),
      jti: randomUUID(),
      ...overrides.claims,
    };
    return signJwt(overrides.foreignKey ? foreignKey : key, payload);
  }

  const server = createServer((req, res) => handle(req, res, { tokenFor, getIssuerUrl: () => issuerUrl, key, ttlSeconds }));
  await new Promise((resolve) => server.listen(options.port ?? 0, options.host ?? '127.0.0.1', resolve));
  const { port } = server.address();
  issuerUrl = issuerUrl ?? `http://localhost:${port}`;

  return {
    issuerUrl,
    jwksUri: `${issuerUrl}/jwks`,
    audience,
    port,
    tokenFor,
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

// Local only: a web app on another localhost port (Vite on 5173) may call the issuer. Any origin, never
// credentials; the issuer refuses to start in production and docker-compose binds it to 127.0.0.1.
const CORS = { 'access-control-allow-origin': '*' };

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 4096) req.destroy();
    });
    req.on('end', () => resolve(raw));
  });
}

async function handle(req, res, ctx) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...CORS, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' });
    return res.end();
  }
  if (req.method === 'GET' && url.pathname === '/.well-known/openid-configuration') {
    const iss = ctx.getIssuerUrl();
    return send(res, 200, { issuer: iss, jwks_uri: `${iss}/jwks`, token_endpoint: `${iss}/token`, id_token_signing_alg_values_supported: ['RS256'] });
  }
  if (req.method === 'GET' && url.pathname === '/jwks') return send(res, 200, { keys: [ctx.key.jwk] });
  if (req.method === 'POST' && url.pathname === '/token') {
    const raw = await readBody(req);
    let username;
    try {
      username = (req.headers['content-type'] ?? '').includes('json') ? JSON.parse(raw).username : new URLSearchParams(raw).get('username');
    } catch {
      return send(res, 400, { error: 'invalid_request' });
    }
    if (!SEEDED_USERS[username]) return send(res, 400, { error: 'invalid_request', error_description: 'unknown test user' });
    return send(res, 200, { access_token: ctx.tokenFor(username), token_type: 'Bearer', expires_in: ctx.ttlSeconds });
  }
  return send(res, 404, { error: 'not_found' });
}

module.exports = { SEEDED_USERS, DEFAULT_AUDIENCE, createIssuer };
