-- Wiki pages: the current version of each page.
CREATE TABLE pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);

CREATE INDEX pages_updated_at ON pages (updated_at);

-- Every saved version of every page (append-only).
CREATE TABLE revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  edited_at TEXT NOT NULL,
  edited_by TEXT NOT NULL,
  UNIQUE (slug, version)
);

INSERT INTO pages (slug, title, body, version, updated_at, updated_by)
VALUES (
  'home',
  'Home',
  'Welcome to the Moon Moon Farm house wiki!

Anyone in the house can edit any page — click **Edit** above.

Link to other pages with double brackets, like [[House Rules]] or [[Chores]].
Links to pages that don''t exist yet show up in red; click one to create it.

## Some pages to start
- [[House Rules]]
- [[Chores]]
- [[Kitchen]]
- [[Garden]]
- [[Wifi and Utilities]]
',
  1,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  'moonmoon'
);

INSERT INTO revisions (slug, version, title, body, edited_at, edited_by)
SELECT slug, version, title, body, updated_at, updated_by FROM pages WHERE slug = 'home';
