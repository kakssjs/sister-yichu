CREATE TABLE wardrobe_photos (
  object_key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  byte_length INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE wardrobe_photo_chunks (
  object_key TEXT NOT NULL REFERENCES wardrobe_photos(object_key) ON DELETE CASCADE,
  part INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY(object_key,part)
);
