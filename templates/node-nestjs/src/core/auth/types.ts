// Authorization vocabulary (guidelines AUTHORIZATION.md section 2).

/** The one role list. Roles in a token that are not listed here are ignored. */
export const ROLES = ['user', 'admin', 'system'] as const;
export type Role = (typeof ROLES)[number];

/** own: records the actor owns · tenant: records in the actor's tenant · any: all records (audited). */
export const GRANTS = ['own', 'tenant', 'any'] as const;
export type Grant = (typeof GRANTS)[number];

/** The verified caller. Built only by core/auth from a verified token. */
export interface Actor {
  readonly id: string;
  readonly roles: readonly Role[];
  readonly tenantId?: string;
}

/** Result of a successful authorize(): which records this actor may touch for this action. */
export interface Scope {
  readonly actor: Actor;
  readonly action: string;
  readonly grant: Grant;
}

/** A record that belongs to someone. */
export interface OwnedResource {
  readonly ownerId: string;
  readonly tenantId?: string | null;
}
