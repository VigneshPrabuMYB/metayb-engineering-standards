// The one sign-in interface the web app uses (security area 02, decided 2026-12-14).
// The template ships no sign-in method: the project writes one adapter for its own method
// (single sign-on library, OTP or password routes on its own API) that implements AuthClient.
// Rules for every adapter: tokens in memory only (never localStorage/sessionStorage), the API gets an
// access token issued for the API, and sign-out forgets everything the adapter holds.

export interface AuthUser {
  /** Stable user ID from the token (with Entra ID: oid). For display and keys only; the API decides access. */
  readonly id: string;
  readonly name: string;
  readonly roles: readonly string[];
}

export interface SignInOptions {
  /** Adapter-specific choice, such as which seeded test user (local) or which login hint (SSO). */
  readonly user?: string;
}

export interface AuthClient {
  /** True only for adapters that must never run in a production build. */
  readonly localOnly: boolean;
  signIn(options?: SignInOptions): Promise<void>;
  signOut(): Promise<void>;
  currentUser(): AuthUser | undefined;
  /** The access token for API calls, or undefined when signed out. May refresh it silently. */
  accessToken(): Promise<string | undefined>;
  /** Called after every sign-in and sign-out. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function assertAuthClientAllowed(client: AuthClient, config: { readonly isProduction: boolean }): void {
  if (client.localOnly && config.isProduction) {
    throw new Error(
      'A local-only sign-in (localDevAuth) cannot run in a production build. Use the project sign-in adapter.',
    );
  }
}

/** A small listener set, shared by adapters. */
export function listeners() {
  const set = new Set<() => void>();
  return {
    add(listener: () => void) {
      set.add(listener);
      return () => {
        set.delete(listener);
      };
    },
    notify() {
      for (const listener of set) listener();
    },
  };
}
