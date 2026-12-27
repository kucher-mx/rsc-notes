import { Suspense, useState } from 'react';
import { Link, Route, Switch, useRoute } from 'wouter';

// components
import { NotFoundPage } from '../../pages/not-found/not-found';
import { NotesPage } from '../../pages/notes/notes';
import { SettingsPage } from '../../pages/settings/settings';

// styles
import styles from './app.module.css';

function Navigation() {
  const [isNotes] = useRoute('/');
  const [isSettings] = useRoute('/settings');

  return (
    <nav className={styles.navigation} aria-label="Main">
      <svg width="30" height="32" viewBox="0 0 30 32" aria-hidden="true">
        <rect x="4" y="2" width="24" height="28" rx="5" fill="currentColor" />
        <path
          d="M2 9h5M2 16h5M2 23h5"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M10 3v26M14 10h9M14 15h6" stroke="white" strokeWidth="1.6" />
      </svg>

      <Link href="/" aria-current={isNotes ? 'page' : undefined}>
        Notes
      </Link>

      <Link href="/settings" aria-current={isSettings ? 'page' : undefined}>
        Settings
      </Link>
    </nav>
  );
}

export function App() {
  const [wrapCode, setWrapCode] = useState(false);

  return (
    <div className={styles.app} data-wrap-code={wrapCode}>
      <Navigation />

      <Switch>
        <Route path="/">
          <Suspense fallback={<p>Loading notes...</p>}>
            <NotesPage />
          </Suspense>
        </Route>

        <Route path="/settings">
          <SettingsPage wrapCode={wrapCode} onWrapCodeChange={setWrapCode} />
        </Route>

        <Route component={NotFoundPage} />
      </Switch>
    </div>
  );
}
