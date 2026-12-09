// Test-only routes for the app-level boundary tests (test/app). They stand in for features, so the
// app defaults can be proven before any feature exists. Never imported by src/.

import { Body, Controller, Delete, Get, HttpCode, Module, Param, Post } from '@nestjs/common';
import { IsString } from 'class-validator';
import { SEEDED_USERS } from '../../test-auth/issuer.cjs';
import {
  Action,
  BusinessRuleError,
  ConflictError,
  CurrentScope,
  definePolicy,
  DependencyError,
  ForbiddenError,
  PolicyModule,
  RouteRateLimit,
  type Scope,
  ScopedAccess,
} from '../../src/core';

class EchoDto {
  @IsString()
  text!: string;
}

/** Leaks internals on purpose, so tests can prove the error handler hides them. */
// Built at runtime, so no credential-shaped literal is committed.
export const FAKE_PASSWORD = ['not', 'real', 'pw'].join('-');
export const LEAKY_MESSAGE = `connect failed: postgres://app:${FAKE_PASSWORD}@db.internal:5432 at /srv/app/src/x.ts:12`;

@Controller('probe')
class ProbeController {
  @Get()
  @Action('probe.get')
  get(@CurrentScope() scope: Scope) {
    return { grant: scope.grant };
  }

  @Get('admin')
  @Action('probe.admin')
  adminOnly() {
    return { ok: true };
  }

  @Post()
  @Action('probe.create')
  create(@Body() dto: EchoDto) {
    return { length: dto.text.length };
  }

  @Get('items/:id')
  @Action('probe.get')
  item(@Param('id') id: string) {
    return { id };
  }

  @Get('limited')
  @Action('probe.get')
  @RouteRateLimit(2)
  limited() {
    return { ok: true };
  }

  @Get('boom')
  @Action('probe.get')
  boom() {
    throw new Error(LEAKY_MESSAGE);
  }

  @Get('fail/:kind')
  @Action('probe.get')
  fail(@Param('kind') kind: string) {
    const errors: Record<string, Error> = {
      forbidden: new ForbiddenError(),
      conflict: new ConflictError('already_exists'),
      rule: new BusinessRuleError('limit_reached'),
      dependency: new DependencyError({ cause: new Error(LEAKY_MESSAGE) }),
    };
    throw errors[kind] ?? new Error(LEAKY_MESSAGE);
  }
}

const probePolicy = definePolicy({
  'probe.get': { user: 'own', admin: 'any' },
  'probe.admin': { admin: 'any' },
  'probe.create': { user: 'own' },
});

@Module({ imports: [PolicyModule.forFeature(probePolicy)], controllers: [ProbeController] })
export class ProbeModule {}

// ---------- a sample owned resource, through ScopedAccess like a real repository ----------

export const THING_OF_USER_A = 'thing-a1';
const THINGS = [{ id: THING_OF_USER_A, ownerId: SEEDED_USERS['test-user-a'].sub, title: 'owned by user A' }];
const inScope = (row: (typeof THINGS)[number], where: Record<string, unknown>) =>
  Object.entries(where).every(([key, value]) => (row as Record<string, unknown>)[key] === value);

@Controller('things')
class ThingsController {
  constructor(private readonly access: ScopedAccess) {}

  @Get(':id')
  @Action('things.get')
  get(@CurrentScope() scope: Scope, @Param('id') id: string) {
    return this.access.one(
      scope,
      'thing',
      async (where) => THINGS.find((r) => r.id === id && inScope(r, where)) ?? null,
    );
  }

  @Delete(':id')
  @Action('things.delete')
  @HttpCode(204)
  async remove(@CurrentScope() scope: Scope, @Param('id') id: string): Promise<void> {
    // Counts instead of deleting, so tests can repeat it.
    await this.access.change(scope, 'thing', id, async (where) => ({
      count: THINGS.filter((r) => r.id === id && inScope(r, where)).length,
    }));
  }
}

const thingsPolicy = definePolicy({
  'things.get': { user: 'own', admin: 'any' },
  'things.delete': { user: 'own' },
});

@Module({ imports: [PolicyModule.forFeature(thingsPolicy)], controllers: [ThingsController] })
export class ThingsModule {}
