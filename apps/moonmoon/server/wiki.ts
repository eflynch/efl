import {
  MAX_BODY_LENGTH,
  MAX_TITLE_LENGTH,
  type DeletedPage,
  type Page,
  type PageSummary,
  type Revision,
  type RevisionSummary,
  type SavePageRequest,
} from '../src/shared/wiki';

interface PageRow {
  slug: string;
  title: string;
  body: string;
  version: number;
  updated_at: string;
  updated_by: string;
}

interface RevisionRow {
  id: number;
  slug: string;
  version: number;
  title: string;
  body: string;
  edited_at: string;
  edited_by: string;
}

const toSummary = (r: Omit<PageRow, 'body'>): PageSummary => ({
  slug: r.slug,
  title: r.title,
  version: r.version,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

const toPage = (r: PageRow): Page => ({ ...toSummary(r), body: r.body });

const toRevisionSummary = (r: Omit<RevisionRow, 'slug' | 'body'>): RevisionSummary => ({
  id: r.id,
  version: r.version,
  title: r.title,
  editedAt: r.edited_at,
  editedBy: r.edited_by,
});

export async function listPages(db: D1Database): Promise<PageSummary[]> {
  const { results } = await db
    .prepare(
      'SELECT slug, title, version, updated_at, updated_by FROM pages ORDER BY updated_at DESC',
    )
    .all<Omit<PageRow, 'body'>>();
  return results.map(toSummary);
}

export async function getPage(db: D1Database, slug: string): Promise<Page | null> {
  const row = await db.prepare('SELECT * FROM pages WHERE slug = ?').bind(slug).first<PageRow>();
  return row ? toPage(row) : null;
}

export async function listRevisions(db: D1Database, slug: string): Promise<RevisionSummary[]> {
  const { results } = await db
    .prepare(
      'SELECT id, version, title, edited_at, edited_by FROM revisions WHERE slug = ? ORDER BY version DESC',
    )
    .bind(slug)
    .all<Omit<RevisionRow, 'slug' | 'body'>>();
  return results.map(toRevisionSummary);
}

export async function getRevision(db: D1Database, slug: string, id: number): Promise<Revision | null> {
  const row = await db
    .prepare('SELECT * FROM revisions WHERE slug = ? AND id = ?')
    .bind(slug, id)
    .first<RevisionRow>();
  return row ? { ...toRevisionSummary(row), slug: row.slug, body: row.body } : null;
}

/** Removes a page. Its revisions stay, so it can be restored from its history. */
export async function deletePage(db: D1Database, slug: string): Promise<boolean> {
  const { meta } = await db.prepare('DELETE FROM pages WHERE slug = ?').bind(slug).run();
  return meta.changes > 0;
}

/** Pages that have history but no current version, under their last title. */
export async function listDeletedPages(db: D1Database): Promise<DeletedPage[]> {
  const { results } = await db
    .prepare(
      `SELECT slug, title FROM revisions r
       WHERE slug NOT IN (SELECT slug FROM pages)
         AND version = (SELECT MAX(version) FROM revisions WHERE slug = r.slug)
       ORDER BY title`,
    )
    .all<DeletedPage>();
  return results;
}

export function validateSave(input: unknown): SavePageRequest | string {
  if (typeof input !== 'object' || input === null) return 'Expected a JSON object';
  const { title, body, baseVersion } = input as Record<string, unknown>;
  if (typeof title !== 'string' || !title.trim()) return 'Title is required';
  if (title.length > MAX_TITLE_LENGTH) return 'Title is too long';
  if (typeof body !== 'string') return 'Body must be a string';
  if (body.length > MAX_BODY_LENGTH) return 'Page is too long';
  if (typeof baseVersion !== 'number' || !Number.isInteger(baseVersion) || baseVersion < 0) {
    return 'baseVersion must be a non-negative integer';
  }
  return { title: title.trim(), body, baseVersion };
}

export type SaveResult = { ok: true; page: Page } | { ok: false; current: Page | null };

/**
 * Saves a page if nobody else has saved it since `baseVersion`
 * (optimistic concurrency). baseVersion 0 means "create a new page".
 *
 * A page that was deleted and is created again carries on from its old version
 * numbers, so its old revisions stay distinct.
 *
 * The revision row is copied *from the pages row*, so even under a race it
 * always records what was actually stored; UNIQUE(slug, version) + OR IGNORE
 * make the copy a no-op when our write lost.
 */
export async function savePage(
  db: D1Database,
  slug: string,
  req: SavePageRequest,
  email: string,
  now = new Date().toISOString(),
): Promise<SaveResult> {
  const write =
    req.baseVersion === 0
      ? db
          .prepare(
            `INSERT INTO pages (slug, title, body, version, updated_at, updated_by)
             VALUES (?1, ?2, ?3,
               (SELECT COALESCE(MAX(version), 0) + 1 FROM revisions WHERE slug = ?1), ?4, ?5)
             ON CONFLICT (slug) DO NOTHING`,
          )
          .bind(slug, req.title, req.body, now, email)
      : db
          .prepare(
            `UPDATE pages SET title = ?, body = ?, version = ?, updated_at = ?, updated_by = ?
             WHERE slug = ? AND version = ?`,
          )
          .bind(req.title, req.body, req.baseVersion + 1, now, email, slug, req.baseVersion);

  const recordRevision = db
    .prepare(
      `INSERT OR IGNORE INTO revisions (slug, version, title, body, edited_at, edited_by)
       SELECT slug, version, title, body, updated_at, updated_by FROM pages
       WHERE slug = ?`,
    )
    .bind(slug);

  const [writeResult] = await db.batch([write, recordRevision]);
  const current = await getPage(db, slug);
  if (writeResult.meta.changes === 0 || !current) return { ok: false, current };
  return { ok: true, page: current };
}
