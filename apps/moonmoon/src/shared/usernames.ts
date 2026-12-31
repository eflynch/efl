// Shared between the browser app and the Pages Functions API.

/** Chosen usernames by email address. */
export type Usernames = Record<string, string>;

export const MAX_USERNAME_LENGTH = 30;

export const normalizeUsername = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ');

/** What's wrong with a (normalized) username, or null if it's fine. */
export function usernameProblem(name: string): string | null {
  if (!name) return 'Pick a username';
  if (name.length > MAX_USERNAME_LENGTH) return `Usernames can be at most ${MAX_USERNAME_LENGTH} characters`;
  if (!/^[\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d\ufe0f ._'’-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    return 'Use letters, numbers, spaces, emoji and . _ - \' only, with at least one letter or number';
  }
  return null;
}

/** "alex@example.com" -> "alex": what people are called until they pick a username. */
export const nameFromEmail = (email: string) => email.split('@')[0];
