// Authentication: turns a bearer token into an Actor. Projects swap the provider (Entra ID,
// Keycloak, ...) through configuration; the interface stays the same. Locally and in tests the
// tokens come from the fake issuer in test-auth/.

import { createRemoteJWKSet, type JWTPayload, jwtVerify } from 'jose';
import type { AppConfig } from '../config/config.js';
import { UnauthenticatedError } from '../errors/errors.js';
import { type Actor, ROLES, type Role } from './types.js';

export interface TokenVerifier {
  verify(token: string): Promise<Actor>;
}

export interface ClaimNames {
  /** The claim holding the roles (array or space-separated string). */
  rolesClaim: string;
  /** The claim holding the stable user ID: oid with Entra ID (default), sub elsewhere. Never email. */
  userIdClaim: string;
}

const ALGORITHMS = ['RS256', 'PS256', 'ES256'];
const CLOCK_TOLERANCE_SECONDS = 30;
const DISCOVERY_TIMEOUT_MS = 5000;

function rolesFrom(claim: unknown): Role[] {
  const values = Array.isArray(claim) ? claim : typeof claim === 'string' ? claim.split(' ') : [];
  return values.filter((r): r is Role => typeof r === 'string' && (ROLES as readonly string[]).includes(r));
}

export function actorFrom(payload: JWTPayload, claims: ClaimNames): Actor {
  const id = payload[claims.userIdClaim];
  if (typeof id !== 'string' || id.length === 0) throw new UnauthenticatedError();
  const tenant = payload['tenant_id'];
  return Object.freeze({
    id,
    roles: Object.freeze(rolesFrom(payload[claims.rolesClaim])),
    ...(typeof tenant === 'string' && tenant ? { tenantId: tenant } : {}),
  });
}

/** OIDC / JWT verifier: signature against the issuer's JWKS, plus issuer, audience, expiry. */
export class OidcJwtVerifier implements TokenVerifier {
  private jwks?: ReturnType<typeof createRemoteJWKSet>;

  constructor(private readonly settings: AppConfig['auth']) {}

  async verify(token: string): Promise<Actor> {
    try {
      const { payload } = await jwtVerify(token, await this.keys(), {
        issuer: this.settings.issuer,
        audience: this.settings.audience,
        algorithms: ALGORITHMS,
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
        requiredClaims: ['exp'],
      });
      return actorFrom(payload, this.settings);
    } catch (cause) {
      if (cause instanceof UnauthenticatedError) throw cause;
      throw new UnauthenticatedError({ cause });
    }
  }

  private async keys(): Promise<ReturnType<typeof createRemoteJWKSet>> {
    if (!this.jwks) this.jwks = createRemoteJWKSet(new URL(this.settings.jwksUri ?? (await this.discoverJwksUri())));
    return this.jwks;
  }

  // Login discovery is part of authentication, so it is the one outbound call outside src/core/http.
  private async discoverJwksUri(): Promise<string> {
    const url = `${this.settings.issuer}/.well-known/openid-configuration`;
    const res = await fetch(url, { signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS), redirect: 'error' });
    if (!res.ok) throw new Error(`OIDC discovery failed with HTTP ${res.status}`);
    const body = (await res.json()) as { jwks_uri?: unknown };
    if (typeof body.jwks_uri !== 'string') throw new Error('OIDC discovery returned no jwks_uri');
    return body.jwks_uri;
  }
}
