CREATE TABLE tryon_identities (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  source_hash TEXT NOT NULL,
  object_key TEXT,
  seed INTEGER NOT NULL CHECK(seed BETWEEN 0 AND 2147483647),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
