// Types for issuer.cjs (fake OIDC issuer, local development and tests only).

export interface SeededUser {
  /** The stable user ID the API uses (AUTH_USER_ID_CLAIM, default oid). */
  readonly oid: string;
  /** Per-app subject with Entra ID; deliberately different from oid. */
  readonly sub: string;
  readonly roles: readonly string[];
}

export type SeededUsername = 'test-user-a' | 'test-user-b' | 'test-admin';

export declare const SEEDED_USERS: Readonly<Record<SeededUsername, SeededUser>>;
export declare const DEFAULT_AUDIENCE: string;

export interface TokenOverrides {
  /** Seconds until expiry; negative gives an already-expired token. */
  ttlSeconds?: number;
  audience?: string;
  issuer?: string;
  roles?: string[];
  claims?: Record<string, unknown>;
  /** Sign with a key that is not in the JWKS (invalid signature). */
  foreignKey?: boolean;
}

export interface FakeIssuer {
  readonly issuerUrl: string;
  readonly jwksUri: string;
  readonly audience: string;
  readonly port: number;
  tokenFor(username: SeededUsername, overrides?: TokenOverrides): string;
  stop(): Promise<void>;
}

export interface IssuerOptions {
  port?: number;
  host?: string;
  issuerUrl?: string;
  audience?: string;
  ttlSeconds?: number;
}

export declare function createIssuer(options?: IssuerOptions): Promise<FakeIssuer>;
