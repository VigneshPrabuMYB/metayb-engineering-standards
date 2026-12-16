import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app';
import { createAuthClient } from '../sign-in';

afterEach(cleanup);

describe('createAuthClient (the project sign-in choice)', () => {
  it('uses the local test sign-in when VITE_LOCAL_AUTH_URL is set outside production', () => {
    const client = createAuthClient({
      apiUrl: 'http://localhost:3000',
      localAuthUrl: 'http://localhost:4010',
      isProduction: false,
      project: {},
    });
    expect(client.localOnly).toBe(true);
  });

  it('refuses the local test sign-in in a production build', () => {
    expect(() =>
      createAuthClient({
        apiUrl: 'https://api.example.com',
        localAuthUrl: 'http://localhost:4010',
        isProduction: true,
        project: {},
      }),
    ).toThrow(/local-only sign-in/i);
  });

  it('says what to do when the project has not written its sign-in adapter yet', () => {
    expect(() => createAuthClient({ apiUrl: 'https://api.example.com', isProduction: true, project: {} })).toThrow(
      /sign-in adapter/,
    );
  });
});

describe('App', () => {
  it('renders the status page with the configured API and sign-in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 })),
    );
    render(
      <App
        config={{
          apiUrl: 'http://localhost:3000',
          localAuthUrl: 'http://localhost:4010',
          isProduction: false,
          project: {},
        }}
      />,
    );
    expect(await screen.findByText('API: ok')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in as test-user-a' })).toBeTruthy();
  });
});
