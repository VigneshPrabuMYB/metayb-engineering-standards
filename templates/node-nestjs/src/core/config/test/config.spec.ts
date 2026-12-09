import { ConfigError, loadConfig } from '../config';

const VALID = {
  DATABASE_URL: 'postgresql://app:example@localhost:5432/app',
  AUTH_ISSUER: 'http://localhost:4010/',
  AUTH_AUDIENCE: 'metayb-api',
};

describe('loadConfig', () => {
  it('applies safe defaults', () => {
    const config = loadConfig(VALID);
    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.auth.issuer).toBe('http://localhost:4010');
    expect(config.security).toEqual({
      corsOrigins: [],
      bodyLimit: '100kb',
      rateLimitPerMinute: 120,
      trustProxy: false,
    });
    expect(config.http.allowedHosts).toEqual([]);
  });

  it('converts and splits values', () => {
    const config = loadConfig({
      ...VALID,
      PORT: '8080',
      CORS_ORIGINS: 'https://app.example, https://admin.example',
      TRUST_PROXY: 'true',
    });
    expect(config.port).toBe(8080);
    expect(config.security.corsOrigins).toEqual(['https://app.example', 'https://admin.example']);
    expect(config.security.trustProxy).toBe(true);
  });

  it('refuses to start with missing or invalid values, naming variables but never values', () => {
    const fakePassword = ['not', 'real', 'pw'].join('-'); // built at runtime: no credential-shaped literal in Git
    let error: unknown;
    try {
      loadConfig({ AUTH_ISSUER: 'not-a-url', AUTH_AUDIENCE: 'x', DATABASE_URL: `mysql://root:${fakePassword}@db/app` });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as Error).message).toMatch(/AUTH_ISSUER, DATABASE_URL/);
    expect((error as Error).message).not.toContain(fakePassword);
  });

  it('returns frozen settings', () => {
    expect(Object.isFrozen(loadConfig(VALID))).toBe(true);
  });
});
