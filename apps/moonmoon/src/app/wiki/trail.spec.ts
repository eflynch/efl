import { followTrail, pageFromPath } from './trail';

const walk = (...paths: string[]) => paths.reduce(followTrail, ['home']);

describe('followTrail', () => {
  it('follows links from page to page', () => {
    expect(walk('/house', '/house/wiki/kitchen', '/house/wiki/fridge')).toEqual(['home', 'kitchen', 'fridge']);
  });
  it('starts from home when opened directly', () => {
    expect(walk('/house/wiki/fridge')).toEqual(['home', 'fridge']);
  });
  it('cuts back when returning to an earlier page', () => {
    expect(walk('/house/wiki/a', '/house/wiki/b', '/house/wiki/c', '/house/wiki/a')).toEqual(['home', 'a']);
    expect(walk('/house/wiki/a', '/house/wiki/b', '/house')).toEqual(['home']);
  });
  it('stays put while editing or viewing history', () => {
    expect(walk('/house/wiki/a', '/house/wiki/a/edit', '/house/wiki/a/history')).toEqual(['home', 'a']);
  });
  it('restarts after leaving the wiki', () => {
    expect(walk('/house/wiki/a', '/house/calendar', '/house/wiki/b')).toEqual(['home', 'b']);
    expect(walk('/house/wiki/a', '/house/wiki', '/house/wiki/b')).toEqual(['home', 'b']);
  });
});

it('recognises edit and history screens', () => {
  expect(pageFromPath('/house/wiki/a/edit')).toEqual({ slug: 'a', view: 'edit' });
  expect(pageFromPath('/house/images')).toBeNull();
});
