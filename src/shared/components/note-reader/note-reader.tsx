import Markdown from 'react-markdown';

// types
import type { Note } from '../../data/notes';

// styles
import styles from './note-reader.module.css';

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

type Props = {
  note: Note;
};

export function NoteReader({ note }: Props) {
  return (
    <article className={styles['note-reader']}>
      <h2>{note.title}</h2>

      <time dateTime={note.createdAt}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <rect x="2" y="4" width="16" height="14" rx="3" />
          <path d="M6 2v5m8-5v5M2 9h16" />
        </svg>

        {date.format(new Date(note.createdAt))}
      </time>

      <div className={styles.markdown}>
        <Markdown>{note.content}</Markdown>
      </div>
    </article>
  );
}
