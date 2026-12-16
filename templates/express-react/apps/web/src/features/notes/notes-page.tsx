// The notes page: the signed-in user's notes, with create, edit (with the version the user read) and
// delete. The API decides what the user may see and change; this page only shows the result.

import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { type ApiClient, ApiError, useAuth } from '../../core';
import { type Note, type NotesApi, notesApi } from './notes.api';

const CONFLICT = 'This note was changed somewhere else. Reload to see the latest version.';

/** A message that is safe to show: the API's own message and field names, never raw error text. */
export function messageFor(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong.';
  if (error.code === 'version_conflict') return CONFLICT;
  const fields = (error.details ?? []).map((d) => `${d.field}: ${d.issue}`).join(', ');
  return fields ? `${error.message} (${fields})` : error.message;
}

function NewNoteForm({ notes, onCreated }: { notes: NotesApi; onCreated: (note: Note) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string>();
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      onCreated(await notes.create({ title, body }));
      setTitle('');
      setBody('');
      setError(undefined);
    } catch (e) {
      setError(messageFor(e));
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)}>
      <label>
        Title <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
      </label>
      <label>
        Body <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={10_000} />
      </label>
      <button type="submit">Add note</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

interface ItemProps {
  note: Note;
  notes: NotesApi;
  onChanged: (note: Note) => void;
  onDeleted: (id: string) => void;
}

function NoteItem({ note, notes, onChanged, onDeleted }: ItemProps) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      setError(undefined);
    } catch (e) {
      setError(messageFor(e));
    }
  };
  const save = () =>
    run(async () => {
      onChanged(await notes.update(note.id, { version: note.version, title: draft ?? note.title }));
      setDraft(undefined);
    });
  const remove = () =>
    run(async () => {
      await notes.remove(note.id);
      onDeleted(note.id);
    });
  return (
    <li>
      {draft === undefined ? (
        <strong>{note.title}</strong>
      ) : (
        <label>
          New title <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} />
        </label>
      )}
      {note.body && <p>{note.body}</p>}
      {draft === undefined ? (
        <button onClick={() => setDraft(note.title)}>Edit</button>
      ) : (
        <button onClick={() => void save()}>Save</button>
      )}
      <button onClick={() => void remove()}>Delete</button>
      {error && <p role="alert">{error}</p>}
    </li>
  );
}

function useNotes(notes: NotesApi) {
  const [items, setItems] = useState<Note[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const load = useCallback(
    async (cursor?: string) => {
      try {
        const page = await notes.list(cursor);
        setItems((before) => (cursor ? [...before, ...page.data] : page.data));
        setNext(page.page.nextCursor);
        setState('ready');
      } catch {
        setState('failed');
      }
    },
    [notes],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return { items, setItems, next, state, load };
}

function NotesList({ api }: { api: ApiClient }) {
  const notes = useMemo(() => notesApi(api), [api]);
  const { items, setItems, next, state, load } = useNotes(notes);
  if (state === 'failed') return <p role="alert">Your notes could not be loaded.</p>;
  if (state === 'loading') return <p>Loading notes…</p>;
  return (
    <>
      <NewNoteForm notes={notes} onCreated={(note) => setItems((before) => [note, ...before])} />
      {items.length === 0 && <p>No notes yet.</p>}
      <ul>
        {items.map((note) => (
          <NoteItem
            key={note.id}
            note={note}
            notes={notes}
            onChanged={(changed) => setItems((before) => before.map((n) => (n.id === changed.id ? changed : n)))}
            onDeleted={(id) => setItems((before) => before.filter((n) => n.id !== id))}
          />
        ))}
      </ul>
      {next && <button onClick={() => void load(next)}>Load more</button>}
    </>
  );
}

export function NotesPage({ api }: { api: ApiClient }) {
  const { user } = useAuth();
  return (
    <section>
      <h2>Notes</h2>
      {user ? <NotesList api={api} /> : <p>Sign in to see your notes.</p>}
    </section>
  );
}
