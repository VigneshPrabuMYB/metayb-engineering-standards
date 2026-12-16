// Test-only features for the app-level boundary tests (test/app). They stand in for real features, so
// the app defaults can be proven before any feature exists. Never imported by src/.

import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { SEEDED_USERS } from '../../../../test-auth/issuer.cjs';
import {
  BusinessRuleError,
  ConflictError,
  defineFeature,
  DependencyError,
  ForbiddenError,
  hmacSignature,
  route,
} from '../../src/core/index.js';

/** Leaks internals on purpose, so tests can prove the error handler hides them. */
// Built at runtime, so no credential-shaped literal is committed.
export const FAKE_PASSWORD = ['not', 'real', 'pw'].join('-');
export const LEAKY_MESSAGE = `connect failed: postgres://app:${FAKE_PASSWORD}@db.internal:5432 at /srv/app/src/x.ts:12`;

const failures: Record<string, () => Error> = {
  forbidden: () => new ForbiddenError(),
  conflict: () => new ConflictError('already_exists'),
  rule: () => new BusinessRuleError('limit_reached'),
  dependency: () => new DependencyError({ cause: new Error(LEAKY_MESSAGE) }),
};

export const probeFeature = defineFeature({
  name: 'probe',
  policy: {
    'probe.get': { user: 'own', admin: 'any' },
    'probe.admin': { admin: 'any' },
    'probe.create': { user: 'own' },
  },
  routes: () => [
    route({
      method: 'GET',
      path: '/probe',
      action: 'probe.get',
      handler: (_input, { scope }) => ({ grant: scope.grant }),
    }),
    route({ method: 'GET', path: '/probe/admin', action: 'probe.admin', handler: () => ({ ok: true }) }),
    route({
      method: 'POST',
      path: '/probe',
      action: 'probe.create',
      body: z.strictObject({ text: z.string() }),
      handler: ({ body }) => ({ length: body.text.length }),
    }),
    route({
      method: 'GET',
      path: '/probe/items/:id',
      action: 'probe.get',
      params: z.strictObject({ id: z.string() }),
      handler: ({ params }) => ({ id: params.id }),
    }),
    route({
      method: 'POST',
      path: '/probe/once',
      action: 'probe.create',
      headers: z.strictObject({ 'idempotency-key': z.uuid() }),
      handler: ({ headers }) => ({ key: headers['idempotency-key'] }),
    }),
    route({
      method: 'GET',
      path: '/probe/limited',
      action: 'probe.get',
      rateLimit: { limit: 2 },
      handler: () => ({ ok: true }),
    }),
    route({
      method: 'GET',
      path: '/probe/boom',
      action: 'probe.get',
      handler: () => {
        throw new Error(LEAKY_MESSAGE);
      },
    }),
    route({
      method: 'GET',
      path: '/probe/fail/:kind',
      action: 'probe.get',
      params: z.strictObject({ kind: z.string() }),
      handler: ({ params }) => {
        throw (failures[params.kind] ?? (() => new Error(LEAKY_MESSAGE)))();
      },
    }),
  ],
});

// ---------- a sample owned resource, through ScopedAccess like a real repository ----------

export const THING_OF_USER_A = 'thing-a1';
const THINGS = [{ id: THING_OF_USER_A, ownerId: SEEDED_USERS['test-user-a'].oid, title: 'owned by user A' }];
const matches = (row: (typeof THINGS)[number], where: Record<string, unknown>) =>
  Object.entries(where).every(([key, value]) => (row as Record<string, unknown>)[key] === value);
const thingId = z.strictObject({ id: z.string() });

export const thingsFeature = defineFeature({
  name: 'things',
  policy: { 'things.get': { user: 'own', admin: 'any' }, 'things.delete': { user: 'own' } },
  routes: ({ access }) => [
    route({
      method: 'GET',
      path: '/things/:id',
      action: 'things.get',
      params: thingId,
      handler: ({ params }, { scope }) =>
        access.one(
          scope,
          'thing',
          async (where) => THINGS.find((r) => r.id === params.id && matches(r, where)) ?? null,
        ),
    }),
    route({
      method: 'DELETE',
      path: '/things/:id',
      action: 'things.delete',
      params: thingId,
      handler: async ({ params }, { scope }) => {
        // Counts instead of deleting, so tests can repeat it.
        await access.change(scope, 'thing', params.id, async (where) => ({
          count: THINGS.filter((r) => r.id === params.id && matches(r, where)).length,
        }));
      },
    }),
  ],
});

// ---------- a machine caller: an incoming webhook signed with a shared secret ----------

export const WEBHOOK_SECRET = ['test', 'only', 'webhook', 'value'].join('-');
export const signBody = (body: string, secret = WEBHOOK_SECRET) =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
export const billingWebhook = () =>
  hmacSignature({ name: 'billing-webhook', secret: WEBHOOK_SECRET, header: 'x-signature' });

export const billingFeature = defineFeature({
  name: 'billing',
  policy: { 'billing.receive': { system: 'any' } },
  routes: () => [
    route({
      method: 'POST',
      path: '/billing/events',
      caller: 'billing-webhook',
      action: 'billing.receive',
      status: 200, // received, not created
      body: z.object({ event: z.string() }), // vendor data: typed, not strict
      handler: ({ body }, { scope }) => ({ received: body.event, by: scope.actor.id, grant: scope.grant }),
    }),
  ],
});
