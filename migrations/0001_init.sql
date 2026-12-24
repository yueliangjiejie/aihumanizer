-- Aihumanizer's own tables. Applied with:
--   npx wrangler d1 migrations apply DB --env preview --remote
--   npx wrangler d1 migrations apply DB --env production --remote
-- Allowances live in plans (one row per tier of the pricing contract) and are
-- read by /api/pay/plan, /api/auth/me and /api/humanize; the Worker enforces
-- exactly these numbers, so the pages, the contract and the database agree.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  tier TEXT NOT NULL DEFAULT 'free',
  waffo_customer_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  waffo_order_id TEXT UNIQUE,
  provider TEXT NOT NULL DEFAULT 'waffo',
  amount_cents INTEGER,
  currency TEXT NOT NULL DEFAULT 'USD',
  period TEXT,
  guest_key TEXT,
  mode TEXT NOT NULL DEFAULT 'test',
  waffo_session_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_provider_order ON orders(waffo_order_id);

CREATE TABLE IF NOT EXISTS plans (
  code TEXT PRIMARY KEY,
  price_cents INTEGER NOT NULL,
  billing_period TEXT NOT NULL,
  monthly_words INTEGER NOT NULL DEFAULT 0,
  words_per_run INTEGER NOT NULL DEFAULT 0,
  pack_words INTEGER NOT NULL DEFAULT 0,
  provider_product_id TEXT
);

CREATE TABLE IF NOT EXISTS usage_counters (
  user_id TEXT NOT NULL,
  period TEXT NOT NULL,
  cloud_words_used INTEGER NOT NULL DEFAULT 0,
  pack_words_used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, period)
);

CREATE TABLE IF NOT EXISTS humanize_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  input_text TEXT,
  output_text TEXT,
  words_in INTEGER,
  words_out INTEGER,
  words_charged INTEGER,
  status TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'gemini',
  created_at TEXT NOT NULL,
  purge_after TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jobs_user_time ON humanize_jobs(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_jobs_purge ON humanize_jobs(purge_after);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  ip_prefix TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contact_ip_time ON shipsite_contact_messages(ip_prefix, created_at);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_events_time ON shipsite_events(occurred_at);

-- Payment webhook events, once each: dedup by the provider's event id so a
-- retried callback never grants twice.
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'waffo',
  received_at TEXT NOT NULL
);

-- The pricing contract's tiers, the numbers the checkout charges and the
-- Worker enforces. provider_product_id is filled in when the tier's product
-- is made in this site's own Waffo store.
INSERT OR IGNORE INTO plans (code, price_cents, billing_period, monthly_words, words_per_run, pack_words, provider_product_id) VALUES
  ('free', 0, 'none', 0, 1000, 0, NULL),
  ('pro', 700, 'month', 20000, 2500, 0, NULL),
  ('pro-annual', 7000, 'year', 20000, 2500, 0, NULL),
  ('pack-25k', 1500, 'once', 0, 2500, 25000, NULL);
