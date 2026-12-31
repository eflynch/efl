import { normalizeUsername, usernameProblem } from '../../src/shared/usernames';
import { error, json, type Handler } from '../../server/env';
import { listUsernames, setUsername } from '../../server/usernames';

export const onRequestGet: Handler = async ({ env }) => json(await listUsernames(env.DB));

// Sets your own username; whose it is comes from the sign-in, never the request.
export const onRequestPut: Handler = async ({ env, request, data }) => {
  const input = (await request.json().catch(() => null)) as { username?: unknown } | null;
  if (typeof input?.username !== 'string') return error(400, 'Expected a username');
  const username = normalizeUsername(input.username);
  const problem = usernameProblem(username);
  if (problem) return error(400, problem);
  if (!(await setUsername(env.DB, data.email, username))) {
    return error(400, `Someone already goes by “${username}”`);
  }
  return json(await listUsernames(env.DB));
};
