// The web app's root: wires the project's sign-in and the API client, then shows the pages.

import { useMemo } from 'react';
import { AuthProvider, createApiClient, type WebConfig } from './core';
import { NotesPage } from './features/notes/notes-page';
import { StatusPage } from './features/status/status-page';
import { createAuthClient } from './sign-in';

export function App({ config }: { config: WebConfig }) {
  const auth = useMemo(() => createAuthClient(config), [config]);
  const api = useMemo(() => createApiClient({ baseUrl: config.apiUrl, auth }), [config, auth]);
  return (
    <AuthProvider client={auth}>
      <StatusPage api={api} />
      <NotesPage api={api} />
    </AuthProvider>
  );
}
