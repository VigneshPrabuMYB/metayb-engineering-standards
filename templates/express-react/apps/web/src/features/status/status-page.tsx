// Sample page: shows whether the API is up (public GET /v1/health) and who is signed in.
// The interface restricts nothing on its own; the API checks every call (security area 06).

import { useEffect, useState } from 'react';
import { z } from 'zod';
import { type ApiClient, LOCAL_TEST_USERS, useAuth } from '../../core';

const Health = z.strictObject({ status: z.literal('ok') });

type ApiState = 'checking' | 'ok' | 'unreachable';

function useApiStatus(api: ApiClient): ApiState {
  const [state, setState] = useState<ApiState>('checking');
  useEffect(() => {
    let active = true;
    api
      .request('GET', '/v1/health', { schema: Health })
      .then(() => active && setState('ok'))
      .catch(() => active && setState('unreachable'));
    return () => {
      active = false;
    };
  }, [api]);
  return state;
}

function SignInPanel() {
  const { user, localOnly, signIn, signOut } = useAuth();
  if (user) {
    return (
      <p>
        Signed in as {user.name} ({user.roles.join(', ')}) <button onClick={() => void signOut()}>Sign out</button>
      </p>
    );
  }
  return (
    <div>
      <p>Not signed in</p>
      {localOnly &&
        LOCAL_TEST_USERS.map((name) => (
          <button key={name} onClick={() => void signIn({ user: name })}>
            Sign in as {name}
          </button>
        ))}
    </div>
  );
}

export function StatusPage({ api }: { api: ApiClient }) {
  const status = useApiStatus(api);
  return (
    <main>
      <h1>App status</h1>
      <p>API: {status}</p>
      <SignInPanel />
    </main>
  );
}
