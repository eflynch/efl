import { normalizeUsername, usernameProblem } from './usernames';

it('accepts ordinary names', () => {
  for (const name of ['Sam', 'josé', "O'Brien 2", 'moon_moon', 'Luna 🌙', '小明']) {
    expect(usernameProblem(name)).toBeNull();
  }
});

it('rejects empty, long and odd ones', () => {
  for (const name of ['', 'x'.repeat(31), '...', '🌙', 'a@b.com', '<b>', 'a\u202eb']) {
    expect(usernameProblem(name)).not.toBeNull();
  }
});

it('tidies spaces', () => {
  expect(normalizeUsername('  Moon   Moon ')).toBe('Moon Moon');
});
