import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { loadWebConfig, WebConfigError } from '../config';

const VALID = { VITE_API_URL: 'http://localhost:3000', PROD: false, MODE: 'development' };

describe('loadWebConfig', () => {
  it('reads the API address and the local sign-in address', () => {
    expect(loadWebConfig({ ...VALID, VITE_LOCAL_AUTH_URL: 'http://localhost:4010/' })).toEqual({
      apiUrl: 'http://localhost:3000',
      localAuthUrl: 'http://localhost:4010',
      isProduction: false,
      project: {},
    });
  });

  it('drops a trailing slash so paths join cleanly', () => {
    expect(loadWebConfig({ ...VALID, VITE_API_URL: 'https://api.example.com/' }).apiUrl).toBe(
      'https://api.example.com',
    );
  });

  it('refuses a missing or non-http API address, naming the variable', () => {
    expect(() => loadWebConfig({ PROD: false, MODE: 'development' })).toThrow(/VITE_API_URL/);
    expect(() => loadWebConfig({ ...VALID, VITE_API_URL: 'javascript:alert(1)' })).toThrow(WebConfigError);
  });

  it('requires https for the API in a production build', () => {
    expect(() => loadWebConfig({ ...VALID, PROD: true, MODE: 'production' })).toThrow(/VITE_API_URL/);
    expect(loadWebConfig({ ...VALID, VITE_API_URL: 'https://api.example.com', PROD: true }).isProduction).toBe(true);
  });

  it('returns frozen settings', () => {
    expect(Object.isFrozen(loadWebConfig(VALID))).toBe(true);
  });
});

describe("loadWebConfig: the project's own variables", () => {
  // The project's own VITE_ variables live in config/project.ts (project-owned, never synced).
  it('validates the project variables and returns them as config.project', () => {
    const projectEnv = z.object({ VITE_SUPPORT_EMAIL: z.email() });
    const config = loadWebConfig(
      { VITE_API_URL: 'http://localhost:3000', VITE_SUPPORT_EMAIL: 'help@example.com' },
      projectEnv,
    );
    expect(config.project).toEqual({ VITE_SUPPORT_EMAIL: 'help@example.com' });
    expect(Object.isFrozen(config.project)).toBe(true);
  });

  it('names a missing project variable together with core ones', () => {
    const projectEnv = z.object({ VITE_SUPPORT_EMAIL: z.email() });
    expect(() => loadWebConfig({}, projectEnv)).toThrow('VITE_API_URL, VITE_SUPPORT_EMAIL');
  });

  it('refuses a project variable that is not VITE_ or redefines a core one', () => {
    expect(() =>
      loadWebConfig({ VITE_API_URL: 'http://localhost:3000' }, z.object({ SECRET_KEY: z.string() })),
    ).toThrow('SECRET_KEY must start with VITE_');
    expect(() =>
      loadWebConfig({ VITE_API_URL: 'http://localhost:3000' }, z.object({ VITE_API_URL: z.string() })),
    ).toThrow('VITE_API_URL is a core setting');
  });
});
