CREATE INDEX registrations_affiliate_slug_compact ON registrations(REPLACE(affiliate_slug, '-', ''));
--> statement-breakpoint
CREATE INDEX vip_affiliates_slug_compact ON vip_affiliates(REPLACE(slug, '-', ''));
