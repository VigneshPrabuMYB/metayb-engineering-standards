import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ConfigError, loadConfig } from '../config.js';

const VALID = {
  DATABASE_URL: 'postgresql://app:example@localhost:5432/app',
  AUTH_ISSUER: 'http://localhost:4010/',
  AUTH_AUDIENCE: 'metayb-api',
};

function configError(env: Record<string, string>, projectEnv?: z.ZodObject): Error {
  try {
    loadConfig(env, projectEnv);
  } catch (e) {
    expect(e).toBeInstanceOf(ConfigError);
    return e as Error;
  }
  throw new Error('expected a ConfigError');
}

describe('loadConfig', () => {
  it('applies safe defaults', () => {
    const config = loadConfig(VALID);
    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.auth).toEqual({
      issuer: 'http://localhost:4010',
      audience: 'metayb-api',
      rolesClaim: 'roles',
      userIdClaim: 'oid',
    });
    expect(config.security).toEqual({
      corsOrigins: [],
      bodyLimit: '100kb',
      rateLimitPerMinute: 120,
      trustProxyHops: 0,
    });
    expect(config.http).toEqual({ allowedHosts: [], timeoutMs: 5000 });
  });

  it('converts and splits values', () => {
    const config = loadConfig({
      ...VALID,
      PORT: '8080',
      CORS_ORIGINS: 'https://app.example, https://admin.example',
      TRUST_PROXY_HOPS: '1',
      AUTH_USER_ID_CLAIM: 'sub',
    });
    expect(config.port).toBe(8080);
    expect(config.security.corsOrigins).toEqual(['https://app.example', 'https://admin.example']);
    expect(config.security.trustProxyHops).toBe(1);
    expect(config.auth.userIdClaim).toBe('sub');
  });

  it('trusts proxies only by hop count: true/false are refused (decided 2026-12-14)', () => {
    expect(configError({ ...VALID, TRUST_PROXY_HOPS: 'true' }).message).toMatch(/TRUST_PROXY_HOPS/);
    expect(configError({ ...VALID, TRUST_PROXY_HOPS: '-1' }).message).toMatch(/TRUST_PROXY_HOPS/);
  });

  it('never accepts email as the user id claim', () => {
    expect(configError({ ...VALID, AUTH_USER_ID_CLAIM: 'email' }).message).toMatch(/AUTH_USER_ID_CLAIM/);
  });

  it('refuses to start with missing or invalid values, naming variables but never values', () => {
    const fakePassword = ['not', 'real', 'pw'].join('-'); // built at runtime: no credential-shaped literal in Git
    const error = configError({
      AUTH_ISSUER: 'not-a-url',
      AUTH_AUDIENCE: 'x',
      DATABASE_URL: `mysql://root:${fakePassword}@db/app`,
    });
    expect(error.message).toMatch(/AUTH_ISSUER, DATABASE_URL/);
    expect(error.message).not.toContain(fakePassword);
  });

  it('returns frozen settings', () => {
    const config = loadConfig(VALID);
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.security)).toBe(true);
  });
});

describe("loadConfig: the project's own variables", () => {
  // The project's own variables live in config/project.ts (project-owned, never synced): core
  // validates them with its own and hands them over as config.project.
  it('validates the project variables with its own and returns them as config.project', () => {
    const projectEnv = z.object({ PAYMENTS_URL: z.url(), PAYMENTS_RETRIES: z.coerce.number().int().default(2) });
    const config = loadConfig({ ...VALID, PAYMENTS_URL: 'https://payments.example.com' }, projectEnv);
    expect(config.project).toEqual({ PAYMENTS_URL: 'https://payments.example.com', PAYMENTS_RETRIES: 2 });
    expect(Object.isFrozen(config.project)).toBe(true);
  });

  it('names missing or invalid project variables together with core ones, never their values', () => {
    const projectEnv = z.object({ PAYMENTS_URL: z.url() });
    const error = configError(
      { AUTH_ISSUER: VALID.AUTH_ISSUER, AUTH_AUDIENCE: 'a', PAYMENTS_URL: 'not-a-url-secret' },
      projectEnv,
    );
    expect(error.message).toContain('DATABASE_URL, PAYMENTS_URL');
    expect(error.message).not.toContain('not-a-url-secret');
  });

  it('refuses a project variable that redefines a core one', () => {
    const projectEnv = z.object({ PORT: z.string() });
    expect(configError(VALID, projectEnv).message).toContain('PORT is a core setting');
  });

  it('has no project variables by default', () => {
    expect(loadConfig(VALID).project).toEqual({});
  });
});
