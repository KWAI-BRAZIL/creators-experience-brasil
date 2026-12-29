ALTER TABLE registrations ADD COLUMN click_count INTEGER NOT NULL DEFAULT 0 CHECK(click_count >= 0);
