import { useState } from 'react';

// methods
import { notesMethods } from '../../data/methods';

// hooks
import { useData } from '../../data-cache/hooks/use-data';
import { usePreloadData } from '../../data-cache/hooks/use-preload-data';
import { useRefreshData } from '../../data-cache/hooks/use-refresh-data';
import { useRequest } from '../../data-cache/use-request';

// types
import type { Note } from '../../data/notes';

// components
import { NoteList } from '../../components/note-list/note-list';
import { NoteReader } from '../../components/note-reader/note-reader';

// styles
import styles from './notes.module.css';

type Props = {
  notes: Note[];
};

export function NotesPage() {
  const getNotes = useRequest(notesMethods.getNotes);
  const request = getNotes();
  const refresh = useRefreshData();

  usePreloadData(request);

  const result = useData(request, { mode: 'soft' });

  if (result.isError) {
    return (
      <div role="alert">
        <p>Unable to load notes.</p>

        <button onClick={() => void refresh(request).catch(() => {})}>Try again</button>
      </div>
    );
  }

  return <NotesWorkspace notes={result.data} />;
}

function NotesWorkspace({ notes }: Props) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(notes[0]?.id);

  const query = search.trim().toLowerCase();
  const matches = query ? notes.filter(note => note.title.toLowerCase().includes(query)) : notes;

  const active = matches.find(note => note.id === selectedId) ?? matches[0];

  return (
    <div className={styles.workspace}>
      <aside className={styles.sidebar} aria-label="Notes">
        <h1>Notes</h1>

        <label className={styles.search}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>

          <input
            type="search"
            placeholder="Search by title"
            aria-label="Search by title"
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        </label>

        <div className={styles.summary}>
          {query ? 'Search results' : 'All notes'} <span>{matches.length}</span>
        </div>

        <NoteList notes={matches} selectedId={active?.id} onSelect={setSelectedId} />
      </aside>

      <main key={active?.id} className={styles.reader}>
        {active ? (
          <NoteReader note={active} />
        ) : (
          <div className={styles.empty} role="status">
            <h2>{notes.length ? 'No matching notes' : 'No notes yet'}</h2>

            {notes.length > 0 && <button onClick={() => setSearch('')}>Clear search</button>}
          </div>
        )}
      </main>
    </div>
  );
}
