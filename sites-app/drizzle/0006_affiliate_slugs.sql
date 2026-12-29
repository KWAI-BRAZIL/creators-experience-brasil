ALTER TABLE registrations ADD COLUMN affiliate_slug TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX registrations_affiliate_slug_unique ON registrations(affiliate_slug);
