// styles
import styles from '../page.module.css';

type Props = {
  wrapCode: boolean;
  onWrapCodeChange: (value: boolean) => void;
};

export function SettingsPage({ wrapCode, onWrapCodeChange }: Props) {
  return (
    <main className={styles.page}>
      <h1>Settings</h1>

      <h2>Reading preferences</h2>

      <label>
        <input
          type="checkbox"
          checked={wrapCode}
          onChange={event => onWrapCodeChange(event.target.checked)}
        />{' '}
        Wrap long lines in code blocks
      </label>
    </main>
  );
}
