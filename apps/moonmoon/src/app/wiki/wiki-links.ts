import { slugify } from '../../shared/wiki';

export const WIKI_PREFIX = '/house/wiki/';

export const wikiPath = (slug: string) => `${WIKI_PREFIX}${slug}`;

// Fenced code blocks and inline code spans: leave [[...]] inside them alone.
const CODE_RE = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`)/;
const LINK_RE = /\[\[([^[\]|\n]+?)(?:\|([^[\]\n]+?))?\]\]/g;

/**
 * Rewrites [[Page Name]] and [[Page Name|label]] into ordinary markdown links
 * to /house/wiki/page-name.
 */
export function expandWikiLinks(markdown: string): string {
  return markdown
    .split(CODE_RE)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part.replace(LINK_RE, (match, target: string, label?: string) => {
            const slug = slugify(target);
            return slug ? `[${(label ?? target).trim()}](${wikiPath(slug)})` : match;
          }),
    )
    .join('');
}

/** "/house/wiki/kitchen" -> "kitchen"; null for anything else. */
export function slugFromHref(href: string | undefined): string | null {
  if (!href?.startsWith(WIKI_PREFIX)) return null;
  const rest = href.slice(WIKI_PREFIX.length);
  return /^[a-z0-9-]+$/.test(rest) ? rest : null;
}
