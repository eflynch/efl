import { slugify, titleFromSlug, isValidSlug } from '../../shared/wiki';
import { expandWikiLinks, slugFromHref } from './wiki-links';

describe('slugify', () => {
  it('makes url-safe slugs', () => {
    expect(slugify('House Rules')).toBe('house-rules');
    expect(slugify('Wifi & Utilities!')).toBe('wifi-utilities');
    expect(slugify('  Café crème  ')).toBe('cafe-creme');
    expect(slugify('!!!')).toBe('');
  });

  it('produces valid slugs', () => {
    for (const t of ['Kitchen', 'A -- B', '2025 Budget', 'x'.repeat(300)]) {
      expect(isValidSlug(slugify(t))).toBe(true);
    }
  });

  it('round-trips a reasonable title', () => {
    expect(titleFromSlug('house-rules')).toBe('House Rules');
  });
});

describe('expandWikiLinks', () => {
  it('turns [[Page]] into a wiki link', () => {
    expect(expandWikiLinks('See [[House Rules]].')).toBe('See [House Rules](/house/wiki/house-rules).');
  });

  it('supports a custom label', () => {
    expect(expandWikiLinks('[[Wifi and Utilities|the wifi]]')).toBe(
      '[the wifi](/house/wiki/wifi-and-utilities)',
    );
  });

  it('handles several links on a line', () => {
    expect(expandWikiLinks('[[A]] and [[B]]')).toBe('[A](/house/wiki/a) and [B](/house/wiki/b)');
  });

  it('leaves code alone', () => {
    const md = 'Use `[[Page]]` to link.\n\n```\n[[Not a link]]\n```\n[[Yes]]';
    expect(expandWikiLinks(md)).toBe(
      'Use `[[Page]]` to link.\n\n```\n[[Not a link]]\n```\n[Yes](/house/wiki/yes)',
    );
  });

  it('leaves links with no usable name alone', () => {
    expect(expandWikiLinks('[[!!!]]')).toBe('[[!!!]]');
  });
});

describe('slugFromHref', () => {
  it('recognises wiki links only', () => {
    expect(slugFromHref('/house/wiki/kitchen')).toBe('kitchen');
    expect(slugFromHref('/house/wiki/kitchen/edit')).toBeNull();
    expect(slugFromHref('https://example.com')).toBeNull();
    expect(slugFromHref(undefined)).toBeNull();
  });
});
