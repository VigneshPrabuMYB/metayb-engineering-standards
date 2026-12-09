// Policies and the authorize() decision (guidelines AUTHORIZATION.md sections 3-4).
// Deny by default: no policy row, or no row entry for any of the actor's roles, means no access.

import { Injectable } from '@nestjs/common';
import { ForbiddenError, NotFoundError } from '../errors/errors';
import { GRANTS, type Actor, type Grant, type OwnedResource, ROLES, type Role, type Scope } from './types';

export type PolicyRows = Record<string, Partial<Record<Role, Grant>>>;

export interface Policy {
  readonly rows: Readonly<Record<string, Readonly<Partial<Record<Role, Grant>>>>>;
}

/** The action name is the API id from APPLICATION.md: `<feature>.<action>` (decision A1). */
const ACTION_ID = /^[a-z][a-z0-9-]*\.[a-z][a-zA-Z0-9-]*$/;
const WIDTH: Record<Grant, number> = { own: 1, tenant: 2, any: 3 };

/** Validates a feature's policy when the app starts; a typo stops the app instead of opening access. */
export function definePolicy(rows: PolicyRows): Policy {
  for (const [action, row] of Object.entries(rows)) {
    if (!ACTION_ID.test(action)) throw new Error(`Policy action "${action}" must be an API id like "notes.get".`);
    for (const [role, grant] of Object.entries(row)) {
      if (!(ROLES as readonly string[]).includes(role)) throw new Error(`Policy "${action}": unknown role "${role}".`);
      if (!(GRANTS as readonly string[]).includes(grant as string)) {
        throw new Error(`Policy "${action}": unknown grant "${String(grant)}" for role "${role}".`);
      }
    }
  }
  return Object.freeze({ rows: Object.freeze({ ...rows }) });
}

/** Every feature's policy rows, collected at startup by PolicyModule.forFeature(). */
@Injectable()
export class PolicyRegistry {
  private readonly rows = new Map<string, Readonly<Partial<Record<Role, Grant>>>>();

  add(policy: Policy): void {
    for (const [action, row] of Object.entries(policy.rows)) {
      if (this.rows.has(action)) throw new Error(`Policy action "${action}" is defined twice.`);
      this.rows.set(action, row);
    }
  }

  row(action: string): Readonly<Partial<Record<Role, Grant>>> | undefined {
    return this.rows.get(action);
  }

  has(action: string): boolean {
    return this.rows.has(action);
  }
}

/** True if the record is inside the scope. */
export function inScope(scope: Scope, resource: OwnedResource): boolean {
  if (scope.grant === 'any') return true;
  if (scope.grant === 'tenant') return !!scope.actor.tenantId && resource.tenantId === scope.actor.tenantId;
  return resource.ownerId === scope.actor.id;
}

/** The WHERE clause for a scope. Repositories spread it into every query on an owned table. */
export function ownerFilter(scope: Scope): { ownerId?: string; tenantId?: string } {
  if (scope.grant === 'any') return {};
  if (scope.grant === 'tenant') return { tenantId: scope.actor.tenantId };
  return { ownerId: scope.actor.id };
}

@Injectable()
export class Authorizer {
  constructor(private readonly registry: PolicyRegistry) {}

  /**
   * authorize(actor, action): the widest grant among the actor's roles, or ForbiddenError (403).
   * authorize(actor, action, resource): also NotFoundError (404) if the record is outside the scope.
   */
  authorize(actor: Actor, action: string, resource?: OwnedResource): Scope {
    const row = this.registry.row(action);
    if (!row) throw new Error(`No policy row for action "${action}".`); // a bug: 500, caught by the route check
    const grant = this.widestGrant(actor, row);
    if (!grant) throw new ForbiddenError();
    const scope: Scope = Object.freeze({ actor, action, grant });
    if (resource && !inScope(scope, resource)) throw new NotFoundError();
    return scope;
  }

  private widestGrant(actor: Actor, row: Readonly<Partial<Record<Role, Grant>>>): Grant | undefined {
    let best: Grant | undefined;
    for (const role of actor.roles) {
      const grant = row[role];
      if (!grant || (grant === 'tenant' && !actor.tenantId)) continue;
      if (!best || WIDTH[grant] > WIDTH[best]) best = grant;
    }
    return best;
  }
}
