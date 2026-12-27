import { Link, useRouter } from 'wouter';

// styles
import styles from '../page.module.css';

export function NotFoundPage() {
  const { ssrContext } = useRouter();

  if (ssrContext) {
    ssrContext.statusCode = 404;
  }

  return (
    <main className={styles.page}>
      <h1>404 · Page not found</h1>

      <Link href="/">Back to notes</Link>
    </main>
  );
}
