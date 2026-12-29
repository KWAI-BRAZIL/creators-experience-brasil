ALTER TABLE registrations ADD COLUMN ticket_type TEXT NOT NULL DEFAULT 'primeiro-lote' CHECK(ticket_type IN ('primeiro-lote','vip'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS registrations_ticket_type_status ON registrations(ticket_type,status);
