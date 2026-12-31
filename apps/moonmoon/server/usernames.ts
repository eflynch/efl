import type { Usernames } from '../src/shared/usernames';

export async function listUsernames(db: D1Database): Promise<Usernames> {
  const { results } = await db
    .prepare('SELECT email, username FROM usernames')
    .all<{ email: string; username: string }>();
  return Object.fromEntries(results.map((r) => [r.email, r.username]));
}

/** Returns false if someone else already goes by that name, ignoring case. */
export async function setUsername(
  db: D1Database,
  email: string,
  username: string,
  now = new Date().toISOString(),
): Promise<boolean> {
  // OR IGNORE skips the write when the UNIQUE username is taken by another row.
  const [, , check] = await db.batch<{ username: string }>([
    db
      .prepare('INSERT OR IGNORE INTO usernames (email, username, updated_at) VALUES (?, ?, ?)')
      .bind(email, username, now),
    db
      .prepare('UPDATE OR IGNORE usernames SET username = ?, updated_at = ? WHERE email = ?')
      .bind(username, now, email),
    db.prepare('SELECT username FROM usernames WHERE email = ?').bind(email),
  ]);
  return check.results[0]?.username === username;
}
