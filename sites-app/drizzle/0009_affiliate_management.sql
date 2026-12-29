CREATE TABLE affiliate_link_settings (
  affiliate_key TEXT PRIMARY KEY NOT NULL,
  preferred_slug TEXT,
  disabled_at TEXT,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE affiliate_link_aliases (
  slug TEXT PRIMARY KEY NOT NULL,
  affiliate_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX affiliate_link_aliases_compact ON affiliate_link_aliases(REPLACE(slug,'-',''));
