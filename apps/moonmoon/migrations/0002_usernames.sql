-- The name each housemate chose to go by. Kept after someone moves out, so
-- their old edits still show it.
CREATE TABLE usernames (
  email TEXT PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  updated_at TEXT NOT NULL
);
