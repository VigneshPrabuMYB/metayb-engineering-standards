// Scoped data access (AUTHORIZATION.md section 5). Repositories run every query on an owned table
// through these helpers:
//   - the query gets the scope's owner/tenant filter (the feature never builds it);
//   - a missing row becomes NotFoundError, identical for "not found" and "not yours";
//   - any use of an `any` or `tenant` grant on records the actor does not own is audited (A3, A4).
//
//   findOwned(scope: Scope, id: string) {
//     return this.access.one(scope, 'note', (where) => this.db.note.findFirst({ where: { id, deletedAt: null, ...where } }));
//   }

import { Injectable } from '@nestjs/common';
import { ownerFilter } from '../auth/policy';
import type { Scope } from '../auth/types';
import { NotFoundError } from '../errors/errors';
import { AuditLogger } from '../logging/logger';

export interface OwnedRow {
  id: string;
  ownerId: string;
  tenantId?: string | null;
}

export type ScopeWhere = ReturnType<typeof ownerFilter>;

const MAX_AUDITED_IDS = 50;

@Injectable()
export class ScopedAccess {
  constructor(private readonly audit: AuditLogger) {}

  /** One record inside the scope, or NotFoundError. */
  async one<T extends OwnedRow>(
    scope: Scope,
    resource: string,
    query: (where: ScopeWhere) => Promise<T | null>,
  ): Promise<T> {
    const row = await query(ownerFilter(scope));
    if (!row) throw new NotFoundError();
    this.recordWiderAccess(scope, resource, [row]);
    return row;
  }

  /** Every matching record inside the scope (lists never include other users' rows). */
  async many<T extends OwnedRow>(
    scope: Scope,
    resource: string,
    query: (where: ScopeWhere) => Promise<T[]>,
  ): Promise<T[]> {
    const rows = await query(ownerFilter(scope));
    this.recordWiderAccess(scope, resource, rows);
    return rows;
  }

  /**
   * A write limited to the scope (updateMany / deleteMany with the filter). Zero rows changed means
   * the record does not exist or is not the actor's: NotFoundError either way.
   */
  async change(
    scope: Scope,
    resource: string,
    id: string,
    write: (where: ScopeWhere) => Promise<{ count: number }>,
    ownerIdBefore?: string,
  ): Promise<void> {
    const { count } = await write(ownerFilter(scope));
    if (count === 0) throw new NotFoundError();
    if (scope.grant !== 'own' && ownerIdBefore !== scope.actor.id) {
      this.audit.record('wider_access', this.auditFields(scope, resource, [id]));
    }
  }

  /** Audit when an `any` / `tenant` grant touched records the actor does not own. */
  private recordWiderAccess(scope: Scope, resource: string, rows: OwnedRow[]): void {
    if (scope.grant === 'own') return;
    const notOwned = rows.filter((r) => r.ownerId !== scope.actor.id);
    if (notOwned.length === 0) return;
    this.audit.record(
      'wider_access',
      this.auditFields(
        scope,
        resource,
        notOwned.map((r) => r.id),
      ),
    );
  }

  private auditFields(scope: Scope, resource: string, ids: string[]): Record<string, unknown> {
    return {
      actorId: scope.actor.id,
      roles: scope.actor.roles,
      action: scope.action,
      grant: scope.grant,
      resource,
      count: ids.length,
      ...(ids.length <= MAX_AUDITED_IDS ? { ids } : {}),
    };
  }
}
