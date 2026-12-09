// Builds the real app for tests: the same AppModule and the same configureApp() as main.ts, with
// the fake OIDC issuer started in-process. Tests call the app over HTTP with seeded-user tokens.
//
//   const t = await createTestApp();
//   await t.http().get('/v1/notes').set(t.auth('test-user-a')).expect(200);
//   await t.close();

import 'reflect-metadata';
import type { DynamicModule, Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { createIssuer, type FakeIssuer, type SeededUsername, type TokenOverrides } from '../../test-auth/issuer.cjs';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export interface TestApp {
  app: NestExpressApplication;
  issuer: FakeIssuer;
  http(): ReturnType<typeof request>;
  /** Authorization header for a seeded user. */
  auth(user: SeededUsername, overrides?: TokenOverrides): { Authorization: string };
  close(): Promise<void>;
}

export interface TestAppOptions {
  /** Extra modules, e.g. a test-only controller. */
  imports?: Array<Type | DynamicModule>;
  /** Environment overrides, e.g. { RATE_LIMIT_PER_MINUTE: '3' }. */
  env?: Record<string, string>;
}

const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  RATE_LIMIT_PER_MINUTE: '1000',
  DATABASE_URL: process.env.DATABASE_URL ?? 'postgresql://app:app@localhost:5432/app',
};

export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const issuer = await createIssuer();
  Object.assign(process.env, TEST_ENV, { AUTH_ISSUER: issuer.issuerUrl, AUTH_AUDIENCE: issuer.audience }, options.env);
  try {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule, ...(options.imports ?? [])] }).compile();
    const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    await configureApp(app);
    return {
      app,
      issuer,
      http: () => request(app.getHttpServer()),
      auth: (user, overrides) => ({ Authorization: `Bearer ${issuer.tokenFor(user, overrides)}` }),
      close: async () => {
        await app.close();
        await issuer.stop();
      },
    };
  } catch (err) {
    await issuer.stop();
    throw err;
  }
}
