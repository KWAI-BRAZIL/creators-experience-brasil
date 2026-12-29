CREATE TABLE special_affiliate_clicks (
  slug TEXT PRIMARY KEY NOT NULL,
  click_count INTEGER NOT NULL DEFAULT 0 CHECK(click_count >= 0)
);
