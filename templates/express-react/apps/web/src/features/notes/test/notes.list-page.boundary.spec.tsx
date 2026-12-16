import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type AuthClient, AuthProvider, createApiClient } from '../../../core';
import { NotesPage } from '../notes-page';

interface StoredNote {
  id: string;
  title: string;
  body: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const AT = '2026-12-14T10:00:00.000Z';
const note = (n: number, extra: Partial<StoredNote> = {}): StoredNote => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  title: `Note ${n}`,
  body: '',
  version: 1,
  createdAt: AT,
  updatedAt: AT,
  ...extra,
});

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

function signedIn(signedInNow = true): AuthClient {
  const user = signedInNow ? { id: 'oid-a', name: 'Test User A', roles: ['user'] } : undefined;
  return {
    localOnly: false,
    signIn: async () => undefined,
    signOut: async () => undefined,
    currentUser: () => user,
    accessToken: async () => (user ? 'a.b.c' : undefined),
    subscribe: () => () => undefined,
  };
}

/** A small stand-in for the notes API, answering like the real one. */
function fakeApi(notes: StoredNote[], answer?: (method: string, url: URL, body: unknown) => Response | undefined) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const custom = answer?.(method, url, body);
    if (custom) return custom;
    const id = url.pathname.split('/')[3];
    if (method === 'GET') return json(200, { data: notes, page: { limit: 20, nextCursor: null } });
    if (method === 'POST') return json(201, note(9, { title: body.title, body: body.body }));
    if (method === 'PATCH') return json(200, { ...notes.find((n) => n.id === id), ...body, version: body.version + 1 });
    return json(204);
  });
}

function show(fetchFn: typeof fetch, auth = signedIn()) {
  const api = createApiClient({ baseUrl: 'http://localhost:3000', auth, fetchFn });
  render(
    <AuthProvider client={auth}>
      <NotesPage api={api} />
    </AuthProvider>,
  );
}

const calls = (fetchFn: ReturnType<typeof vi.fn>) =>
  fetchFn.mock.calls.map(
    ([url, init]) =>
      `${(init as RequestInit | undefined)?.method ?? 'GET'} ${new URL(String(url)).pathname}${new URL(String(url)).search}`,
  );

afterEach(cleanup);

// Boundary tests for notes.list-page (Page: Notes list), from its APPLICATION.md entry.

describe('Page: Notes list (notes.list-page)', () => {
  it('[notes.list-page][access] asks the user to sign in, and calls nothing, when nobody is signed in', async () => {
    const fetchFn = fakeApi([]);
    show(fetchFn, signedIn(false));
    expect(screen.getByText('Sign in to see your notes.')).toBeTruthy();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('[notes.list-page][data] lists the signed-in user’s notes, showing user text as text', async () => {
    show(fakeApi([note(1), note(2, { title: '<img src=x onerror=alert(1)>' })]));
    expect(await screen.findByText('Note 1')).toBeTruthy();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  it('[notes.list-page][inputs] creates a note and shows it', async () => {
    const fetchFn = fakeApi([]);
    show(fetchFn);
    await screen.findByText('No notes yet.');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Groceries' } });
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'milk' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Add note' })));
    expect(await screen.findByText('Groceries')).toBeTruthy();
    const post = fetchFn.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ title: 'Groceries', body: 'milk' });
  });

  it('[notes.list-page][inputs] shows the API’s field errors next to the form', async () => {
    const details = [{ field: 'title', issue: 'too_big' }];
    show(
      fakeApi([], (method) =>
        method === 'POST'
          ? json(400, { error: { code: 'invalid_request', message: 'The request is invalid.', errorId: 'e', details } })
          : undefined,
      ),
    );
    await screen.findByText('No notes yet.');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'x' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Add note' })));
    expect(await screen.findByText('The request is invalid. (title: too_big)')).toBeTruthy();
  });

  it('[notes.list-page][edge-cases] saves an edit with the version it read', async () => {
    const fetchFn = fakeApi([note(1)]);
    show(fetchFn);
    const item = (await screen.findByText('Note 1')).closest('li') as HTMLElement;
    fireEvent.click(within(item).getByRole('button', { name: 'Edit' }));
    fireEvent.change(within(item).getByLabelText('New title'), { target: { value: 'Renamed' } });
    await act(async () => fireEvent.click(within(item).getByRole('button', { name: 'Save' })));
    expect(await screen.findByText('Renamed')).toBeTruthy();
    const patch = fetchFn.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ version: 1, title: 'Renamed' });
  });

  it('[notes.list-page][edge-cases] explains a version conflict instead of overwriting someone else’s change', async () => {
    const conflict = json(409, {
      error: { code: 'version_conflict', message: 'The request conflicts with the current state.', errorId: 'e' },
    });
    show(fakeApi([note(1)], (method) => (method === 'PATCH' ? conflict : undefined)));
    const item = (await screen.findByText('Note 1')).closest('li') as HTMLElement;
    fireEvent.click(within(item).getByRole('button', { name: 'Edit' }));
    await act(async () => fireEvent.click(within(item).getByRole('button', { name: 'Save' })));
    expect(
      await screen.findByText('This note was changed somewhere else. Reload to see the latest version.'),
    ).toBeTruthy();
  });

  it('[notes.list-page][data] deletes a note', async () => {
    const fetchFn = fakeApi([note(1), note(2)]);
    show(fetchFn);
    const item = (await screen.findByText('Note 1')).closest('li') as HTMLElement;
    await act(async () => fireEvent.click(within(item).getByRole('button', { name: 'Delete' })));
    await waitFor(() => expect(screen.queryByText('Note 1')).toBeNull());
    expect(calls(fetchFn)).toContain(`DELETE /v1/notes/${note(1).id}`);
  });

  it('[notes.list-page][data] loads the next page with the cursor the API gave', async () => {
    const fetchFn = fakeApi([], (method, url) => {
      if (method !== 'GET') return undefined;
      return url.searchParams.get('cursor')
        ? json(200, { data: [note(2)], page: { limit: 20, nextCursor: null } })
        : json(200, { data: [note(1)], page: { limit: 20, nextCursor: 'next-1' } });
    });
    show(fetchFn);
    await screen.findByText('Note 1');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Load more' })));
    expect(await screen.findByText('Note 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(calls(fetchFn)).toContain('GET /v1/notes?cursor=next-1');
  });

  it('[notes.list-page][data] refuses an API answer that breaks the contract instead of showing it', async () => {
    show(
      fakeApi([], (method) =>
        method === 'GET'
          ? json(200, { data: [{ id: 'x', ownerId: 'leak' }], page: { limit: 20, nextCursor: null } })
          : undefined,
      ),
    );
    expect(await screen.findByText('Your notes could not be loaded.')).toBeTruthy();
    expect(screen.queryByText('leak')).toBeNull();
  });

  it('[notes.list-page][states] shows a loading message until the notes arrive', async () => {
    let answer: (r: Response) => void = () => undefined;
    const fetchFn = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    show(fetchFn);
    expect(screen.getByText('Loading notes…')).toBeTruthy();
    await waitFor(() => expect(fetchFn).toHaveBeenCalled());
    expect(screen.getByText('Loading notes…')).toBeTruthy();
    await act(async () => answer(json(200, { data: [], page: { limit: 20, nextCursor: null } })));
    expect(await screen.findByText('No notes yet.')).toBeTruthy();
    expect(screen.queryByText('Loading notes…')).toBeNull();
  });

  it('[notes.list-page][states] shows a plain error, with no details, when the API fails', async () => {
    const failure = json(500, {
      error: { code: 'internal_error', message: 'Something went wrong.', errorId: 'e-123' },
    });
    show(fakeApi([], (method) => (method === 'GET' ? failure : undefined)));
    expect(await screen.findByText('Your notes could not be loaded.')).toBeTruthy();
    expect(screen.queryByText(/e-123|internal_error/)).toBeNull();
  });

  it('[notes.list-page][storage] keeps nothing in browser storage or the URL', async () => {
    const url = window.location.href;
    const fetchFn = fakeApi([note(1)]);
    show(fetchFn);
    await screen.findByText('Note 1');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Groceries' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Add note' })));
    await screen.findByText('Groceries');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(window.location.href).toBe(url);
  });
});
