import type { Env } from './env';
import { addHousemate, isAdmin, listHousemates, removeHousemate, signOut } from './housemates';

const env = {
  CF_API_TOKEN: 'token',
  CF_ACCOUNT_ID: 'acct',
  ACCESS_GROUP_ID: 'group',
  ADMIN_EMAILS: 'Boss@example.com, other@example.com',
} as Env;

const country = { geo: { country_code: 'US' } };
let group: Record<string, unknown>;
let writes: Record<string, unknown>[];
const realFetch = global.fetch;

beforeEach(() => {
  writes = [];
  group = {
    id: 'group',
    name: 'Housemates',
    include: [{ email: { email: 'boss@example.com' } }, { email: { email: 'Kim@example.com' } }, country],
    require: [country],
  };
  global.fetch = (async (url: string, init: { method: string; body?: string }) => {
    if (url.endsWith('/revoke_user')) return { ok: false, status: 403, json: async () => ({ success: false }) };
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/acct/access/groups/group');
    if (init.method === 'PUT') writes.push(JSON.parse(init.body as string));
    return { ok: true, status: 200, json: async () => ({ success: true, result: group }) };
  }) as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = realFetch;
});

it('knows the admins, and has none by default', () => {
  expect(isAdmin(env, 'boss@example.com')).toBe(true);
  expect(isAdmin(env, 'kim@example.com')).toBe(false);
  expect(isAdmin({} as Env, '')).toBe(false);
});

it('lists only email rules', async () => {
  expect(await listHousemates(env)).toEqual([
    { email: 'boss@example.com', admin: true },
    { email: 'kim@example.com', admin: false },
  ]);
});

it('adds someone, keeping the rest of the group', async () => {
  await addHousemate(env, 'new@example.com');
  expect(writes).toEqual([
    {
      name: 'Housemates',
      include: [...(group['include'] as unknown[]), { email: { email: 'new@example.com' } }],
      exclude: [],
      require: [country],
    },
  ]);
});

it('does not add someone twice', async () => {
  await addHousemate(env, 'kim@example.com');
  expect(writes).toEqual([]);
});

it('removes someone whatever the letter case, keeping other rules', async () => {
  await removeHousemate(env, 'kim@example.com');
  expect(writes[0]['include']).toEqual([{ email: { email: 'boss@example.com' } }, country]);
});

it('reports when sessions could not be ended', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(await signOut(env, 'kim@example.com')).toBe(false);
  log.mockRestore();
});

it('refuses to run without a token outside local development', async () => {
  await expect(listHousemates({ ADMIN_EMAILS: 'boss@example.com' } as Env)).rejects.toThrow('set up');
});
