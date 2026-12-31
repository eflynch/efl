import { HOME_SLUG } from '../../shared/wiki';

/** The wiki page a path is about, including its edit and history screens; null for anything else. */
export function pageFromPath(pathname: string): { slug: string; view: 'edit' | 'history' | null } | null {
  if (/^\/house\/?$/.test(pathname)) return { slug: HOME_SLUG, view: null };
  const match = /^\/house\/wiki\/([^/]+)(?:\/(edit|history))?\/?$/.exec(pathname);
  return match && { slug: match[1], view: (match[2] as 'edit' | 'history' | undefined) ?? null };
}

/**
 * The pages followed to get here, always starting from home. Returning to a
 * page already on the trail cuts it back to there; leaving the wiki restarts it.
 */
export function followTrail(trail: string[], pathname: string): string[] {
  const slug = pageFromPath(pathname)?.slug;
  if (!slug) return [HOME_SLUG];
  const seen = trail.indexOf(slug);
  return seen === -1 ? [...trail, slug] : trail.slice(0, seen + 1);
}
