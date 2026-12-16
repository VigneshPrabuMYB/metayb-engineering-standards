// Builds the real app for tests: the same createApp() as main.ts, with the fake OIDC issuer started
// in-process. Tests call the app over HTTP with seeded-user tokens.
//
//   const t = await createTestApp();
//   await t.http().get('/v1/notes').set(t.auth('test-user-a')).expect(200);
//   await t.close();

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  createIssuer,
  type FakeIssuer,
  type SeededUsername,
  type TokenOverrides,
} from '../../../../test-auth/issuer.cjs';
import { createApp } from '../../src/app.js';
import { type Database, type Feature, loadConfig, type MachineVerifier, type RouteInfo } from '../../src/core/index.js';

export type AuthHeader = { Authorization: string };

/** Three callers with fresh IDs, so test files never see each other's records and can run in parallel. */
export interface Actors {
  owner: AuthHeader;
  other: AuthHeader;
  admin: AuthHeader;
  ids: { owner: string; other: string; admin: string };
}

export interface TestApp {
  app: ReturnType<typeof createApp>['app'];
  routes: readonly RouteInfo[];
  issuer: FakeIssuer;
  http(): ReturnType<typeof request>;
  /** Authorization header for a seeded user. */
  auth(user: SeededUsername, overrides?: TokenOverrides): AuthHeader;
  /** A user, another user and an admin, each with a new ID. */
  actors(): Actors;
  /** The app's database client, for db-schema tests and clean-up. Connects on first use. */
  readonly db: Database;
  close(): Promise<void>;
}

export interface TestAppOptions {
  /** Extra features, e.g. the test-only probe routes. */
  features?: Feature[];
  /** Machine callers (webhooks, services) the app accepts. */
  machineCallers?: MachineVerifier[];
  /** Environment overrides, e.g. { RATE_LIMIT_PER_MINUTE: '3' }. */
  env?: Record<string, string>;
}

const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  RATE_LIMIT_PER_MINUTE: '1000',
  // docker compose's local database (DB_PORT when 5432 is taken), unless DATABASE_URL is set.
  DATABASE_URL:
    process.env['DATABASE_URL'] ?? `postgresql://app:local_only@localhost:${process.env['DB_PORT'] ?? '5432'}/app`,
};

export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const issuer = await createIssuer();
  try {
    const config = loadConfig({
      ...TEST_ENV,
      AUTH_ISSUER: issuer.issuerUrl,
      AUTH_AUDIENCE: issuer.audience,
      ...options.env,
    });
    const server = createApp(config, { features: options.features, machineCallers: options.machineCallers });
    return {
      app: server.app,
      routes: server.routes,
      issuer,
      http: () => request(server.app),
      auth: (user, overrides) => ({ Authorization: `Bearer ${issuer.tokenFor(user, overrides)}` }),
      actors: () => {
        const ids = { owner: randomUUID(), other: randomUUID(), admin: randomUUID() };
        const as = (user: SeededUsername, oid: string): AuthHeader => ({
          Authorization: `Bearer ${issuer.tokenFor(user, { claims: { oid } })}`,
        });
        return {
          owner: as('test-user-a', ids.owner),
          other: as('test-user-b', ids.other),
          admin: as('test-admin', ids.admin),
          ids,
        };
      },
      get db() {
        return server.services.db;
      },
      close: async () => {
        await server.close();
        await issuer.stop();
      },
    };
  } catch (err) {
    await issuer.stop();
    throw err;
  }
}
