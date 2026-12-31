import { useState, type FormEvent } from 'react';

import { isValidEmail, normalizeEmail, type Housemate } from '../../shared/housemates';
import { api } from '../api';
import { useAsync } from '../use-async';
import { useHouse } from './house-context';
import { ErrorNotice } from './house-layout';
import styles from './house.module.css';

/** Admins add and remove the people who can sign in. */
export function Housemates() {
  const { email, isAdmin } = useHouse();
  if (email === null) return <p className="muted">Loading…</p>;
  if (!isAdmin) return <div className="notice">Only admins can manage people.</div>;
  return <HousemateList />;
}

function HousemateList() {
  const { email: me, usernames } = useHouse();
  const [state] = useAsync(api.listHousemates, []);
  const [updated, setUpdated] = useState<Housemate[] | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>(null);

  if (state.status === 'loading') return <p className="muted">Loading…</p>;
  if (state.status === 'error') return <ErrorNotice error={state.error} />;
  const housemates = updated ?? state.value;

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      setMessage(await action());
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };

  const email = normalizeEmail(newEmail);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !isValidEmail(email)) return;
    run(async () => {
      setUpdated(await api.addHousemate(email));
      setNewEmail('');
      return `${email} can now sign in. No email was sent, so let them know.`;
    });
  };

  const remove = (target: string) => {
    if (!window.confirm(`Remove ${target}? They won’t be able to sign in any more.`)) return;
    run(async () => {
      const result = await api.removeHousemate(target);
      setUpdated(result.housemates);
      return result.signedOut
        ? `${target} was removed and signed out.`
        : `${target} was removed, but couldn’t be signed out. They may keep access until their session expires; you can end it in the Cloudflare dashboard.`;
    });
  };

  return (
    <div className={styles.housemates}>
      <p className="muted">These people can sign in, and read and edit everything in the house site.</p>

      <form className={styles.addHousemate} onSubmit={add}>
        <input
          className="input"
          type="email"
          placeholder="name@example.com"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          aria-label="Email address to add"
        />
        <button className="btn btn-primary" disabled={busy || !isValidEmail(email)}>
          Add
        </button>
      </form>

      <div role="status">{message && <div className="notice">{message}</div>}</div>
      {error !== null && <ErrorNotice error={error} />}

      <ul>
        {housemates.map((h) => (
          <li key={h.email}>
            <span>
              {usernames?.[h.email] && <strong>{usernames[h.email]} </strong>}
              {h.email}
              {h.email === me?.toLowerCase() && <span className="muted"> (you)</span>}
            </span>
            {h.admin ? (
              <span className="muted">Admin</span>
            ) : (
              <button className="btn btn-danger" onClick={() => remove(h.email)} disabled={busy}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
