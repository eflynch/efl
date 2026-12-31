import { imageKeysIn, isValidImageKey, sniffImageType } from './images';

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0)).buffer;

describe('sniffImageType', () => {
  it('recognises supported images', () => {
    expect(sniffImageType(bytes('\xff\xd8\xff\xe0 more'))).toBe('image/jpeg');
    expect(sniffImageType(bytes('\x89PNG\r\n\x1a\n more'))).toBe('image/png');
    expect(sniffImageType(bytes('GIF89a more'))).toBe('image/gif');
    expect(sniffImageType(bytes('RIFF1234WEBPVP8 '))).toBe('image/webp');
  });

  it('rejects everything else', () => {
    expect(sniffImageType(bytes(''))).toBeNull();
    expect(sniffImageType(bytes('<svg onload="x">'))).toBeNull();
    expect(sniffImageType(bytes('RIFF1234WAVEfmt '))).toBeNull();
  });
});

it('only accepts keys we generate', () => {
  expect(isValidImageKey(`${'0'.repeat(36)}.jpg`)).toBe(true);
  expect(isValidImageKey('../secret.jpg')).toBe(false);
});

it('finds the images a page uses', () => {
  const key = `${'a'.repeat(36)}.png`;
  expect([...imageKeysIn(`![x](/api/images/${key}) again ![y](/api/images/${key}) ![z](https://a.b/c.png)`)]).toEqual([key]);
});
