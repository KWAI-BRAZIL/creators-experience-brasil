CREATE TABLE registrations (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  affiliate_code TEXT NOT NULL UNIQUE,
  referral_code TEXT,
  referral_note TEXT,
  client_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')),
  created_at TEXT NOT NULL,
  confirmed_at TEXT,
  commission_paid_at TEXT
);
--> statement-breakpoint
CREATE INDEX registrations_referral_code_idx ON registrations(referral_code);
--> statement-breakpoint
CREATE INDEX registrations_status_idx ON registrations(status);
