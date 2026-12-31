import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { MAX_USERNAME_LENGTH, normalizeUsername, usernameProblem } from '../../shared/usernames';
import { api } from '../api';
import { useHouse } from './house-context';
import { ErrorNotice } from './house-layout';
import styles from './house.module.css';

/** Where you pick the name everyone sees. */
export function UsernamePage() {
  const { email, usernames } = useHouse();
  if (email === null || usernames === null) return <p className="muted">Loading…</p>;
  return <UsernameForm email={email} current={usernames[email] ?? ''} />;
}

function UsernameForm({ email, current }: { email: string; current: string }) {
  const { who, setUsernames } = useHouse();
  const [value, setValue] = useState(current);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const username = normalizeUsername(value);
  const problem = usernameProblem(username);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || problem) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      setUsernames(await api.setUsername(username));
      setValue(username);
      setSaved(true);
    } catch (err) {
      setError(err);
    }
    setSaving(false);
  };

  return (
    <div className={styles.username}>
      <h1>Your username</h1>
      <p className="muted">
        This is the name housemates see on your edits and images, including past ones. You sign in as {email}.
      </p>
      <form onSubmit={save}>
        <input
          className="input"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          placeholder={who(email)}
          maxLength={MAX_USERNAME_LENGTH}
          aria-label="Username"
          autoComplete="nickname"
          autoFocus
        />
        <button className="btn btn-primary" disabled={saving || !!problem || username === current}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>
      {username && problem && <p className="muted">{problem}.</p>}
      <p role="status">{saved && `Hello, ${current}!`}</p>
      {error !== null && <ErrorNotice error={error} />}
    </div>
  );
}

/** Nudges people who haven't picked a username yet. */
export function UsernamePrompt() {
  const { email, usernames, who } = useHouse();
  if (email === null || usernames === null || usernames[email]) return null;
  return (
    <div className={`notice ${styles.usernamePrompt}`}>
      You’re showing up as “{who(email)}”. <Link to="/house/username">Pick a username</Link>
    </div>
  );
}
