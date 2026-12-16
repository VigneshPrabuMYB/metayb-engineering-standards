// Makes the project's AuthClient available to components. Components read the user and call
// signIn/signOut through useAuth(); they never touch tokens.

import { createContext, type ReactNode, useContext, useSyncExternalStore } from 'react';
import type { AuthClient, AuthUser } from './auth-client';

const AuthContext = createContext<AuthClient | undefined>(undefined);

export function AuthProvider({ client, children }: { client: AuthClient; children: ReactNode }) {
  return <AuthContext.Provider value={client}>{children}</AuthContext.Provider>;
}

export interface UseAuth {
  readonly user: AuthUser | undefined;
  readonly localOnly: boolean;
  signIn: AuthClient['signIn'];
  signOut: AuthClient['signOut'];
}

export function useAuth(): UseAuth {
  const client = useContext(AuthContext);
  if (!client) throw new Error('useAuth() needs an <AuthProvider> above it.');
  const user = useSyncExternalStore(client.subscribe, client.currentUser);
  return { user, localOnly: client.localOnly, signIn: client.signIn, signOut: client.signOut };
}
