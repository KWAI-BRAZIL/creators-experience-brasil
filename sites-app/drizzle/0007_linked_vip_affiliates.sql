ALTER TABLE registrations ADD COLUMN linked_vip_slug TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX registrations_linked_vip_unique ON registrations(linked_vip_slug);
