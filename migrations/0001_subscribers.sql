CREATE TABLE subscribers (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  building TEXT,
  -- The consent text the person saw, and when they agreed to it.
  consent TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  unsubscribed_at TEXT
);
