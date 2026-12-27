// types
import type { Note } from '../../data/notes';

// styles
import styles from './note-list.module.css';

const date = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });

type Props = {
  notes: Note[];
  selectedId?: string;
  onSelect: (id: string) => void;
};

export function NoteList({ notes, selectedId, onSelect }: Props) {
  return (
    <ul className={styles['note-list']}>
      {notes.map(note => (
        <li key={note.id}>
          <button aria-current={note.id === selectedId} onClick={() => onSelect(note.id)}>
            <strong>{note.title}</strong>

            <span>
              <time dateTime={note.createdAt}>{date.format(new Date(note.createdAt))}</time>

              {note.content.split('\n', 1)[0]}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
