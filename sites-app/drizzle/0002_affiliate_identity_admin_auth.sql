CREATE TABLE affiliate_drafts (
  client_hash TEXT PRIMARY KEY NOT NULL,
  affiliate_code TEXT NOT NULL UNIQUE,
  click_count INTEGER NOT NULL DEFAULT 0 CHECK(click_count >= 0),
  created_at TEXT NOT NULL
);
--> statement-breakpoint
ALTER TABLE registrations ADD COLUMN recovery_hash TEXT;
--> statement-breakpoint
ALTER TABLE registrations ADD COLUMN recovery_expires INTEGER;
--> statement-breakpoint
CREATE UNIQUE INDEX registrations_recovery_hash_idx ON registrations(recovery_hash) WHERE recovery_hash IS NOT NULL;
--> statement-breakpoint
CREATE INDEX registrations_client_hash_idx ON registrations(client_hash);
--> statement-breakpoint
CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX admin_sessions_expires_idx ON admin_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE admin_login_attempts (
  owner_id TEXT PRIMARY KEY NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
