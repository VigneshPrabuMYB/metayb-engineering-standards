import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, createApiClient, localDevAuth } from '../../../core';
import { StatusPage } from '../status-page';

const b64 = (value: object) => btoa(JSON.stringify(value)).replaceAll('=', '');
const tokenFor = (name: string, roles: string[]) =>
  `${b64({ alg: 'RS256' })}.${b64({ oid: `oid-${name}`, roles, name })}.sig`;

function setup(health: () => Promise<Response>) {
  const issuerFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const user = new URLSearchParams(String(init?.body)).get('username') ?? '';
    return new Response(
      JSON.stringify({ access_token: tokenFor(user, user === 'test-admin' ? ['admin'] : ['user']) }),
      { status: 200 },
    );
  });
  const auth = localDevAuth({ issuerUrl: 'http://localhost:4010', fetchFn: issuerFetch });
  const apiFetch = vi.fn(health);
  const api = createApiClient({ baseUrl: 'http://localhost:3000', auth, fetchFn: apiFetch });
  render(
    <AuthProvider client={auth}>
      <StatusPage api={api} />
    </AuthProvider>,
  );
  return { auth, apiFetch };
}

const ok = async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 });

afterEach(cleanup);

describe('StatusPage', () => {
  it('shows the API status from GET /v1/health', async () => {
    const { apiFetch } = setup(ok);
    expect(await screen.findByText('API: ok')).toBeTruthy();
    expect(apiFetch).toHaveBeenCalledWith(
      'http://localhost:3000/v1/health',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('shows a safe message, never raw error text, when the API cannot be reached', async () => {
    setup(async () => {
      throw new TypeError('connect ECONNREFUSED 127.0.0.1:3000');
    });
    expect(await screen.findByText('API: unreachable')).toBeTruthy();
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull();
  });

  it('signs in as a chosen test user, shows who is signed in, and signs out', async () => {
    const { auth } = setup(ok);
    expect(screen.getByText('Not signed in')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in as test-admin' }));
    expect(await screen.findByText('Signed in as test-admin (admin)')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    });
    expect(screen.getByText('Not signed in')).toBeTruthy();
    expect(auth.currentUser()).toBeUndefined();
  });

  it('renders user-supplied text as text, not HTML', async () => {
    const issuerFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ access_token: tokenFor('<img src=x onerror=alert(1)>', ['user']) }), {
          status: 200,
        }),
    );
    const auth = localDevAuth({ issuerUrl: 'http://localhost:4010', fetchFn: issuerFetch });
    const api = createApiClient({ baseUrl: 'http://localhost:3000', auth, fetchFn: vi.fn(ok) });
    const { container } = render(
      <AuthProvider client={auth}>
        <StatusPage api={api} />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign in as test-user-a' }));
    await waitFor(() => expect(screen.getByText(/Signed in as <img/)).toBeTruthy());
    expect(container.querySelector('img')).toBeNull();
  });
});
