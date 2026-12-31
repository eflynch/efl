// Shared between the browser app and the Pages Functions API.

export interface PageSummary {
  slug: string;
  title: string;
  version: number;
  updatedAt: string;
  updatedBy: string;
}

export interface Page extends PageSummary {
  body: string;
}

export interface RevisionSummary {
  id: number;
  version: number;
  title: string;
  editedAt: string;
  editedBy: string;
}

export interface Revision extends RevisionSummary {
  slug: string;
  body: string;
}

export interface SavePageRequest {
  title: string;
  body: string;
  /** Version the editor started from; 0 when creating a new page. */
  baseVersion: number;
}

export interface DeletedPage {
  slug: string;
  title: string;
}

/** The house home page shows this page, so it can't be deleted. */
export const HOME_SLUG = 'home';

export const MAX_TITLE_LENGTH = 200;
export const MAX_BODY_LENGTH = 200_000;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Wifi & Utilities" -> "wifi-utilities" */
export function slugify(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/, '');
}

export function isValidSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= 100 && SLUG_RE.test(slug);
}

/** "wifi-utilities" -> "Wifi Utilities" (best guess for a new page's title) */
export function titleFromSlug(slug: string): string {
  return slug
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}
