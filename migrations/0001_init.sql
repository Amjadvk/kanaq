-- KanaQ schema. Money is stored in paise (INTEGER). Timestamps are UTC ISO-8601 strings.

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE accounts (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('bank', 'card', 'cash')),
  institution   TEXT NOT NULL,
  last4         TEXT,
  aliases       TEXT NOT NULL DEFAULT '[]',   -- other last digits seen for this account (e.g. its debit card)
  name          TEXT NOT NULL,
  ink           TEXT NOT NULL,
  credit_limit  INTEGER,                       -- cards only, paise
  anchor_amount INTEGER,                       -- manual balance (bank) or outstanding (card), paise
  anchor_at     TEXT,
  archived      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);

CREATE TABLE categories (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  kind     TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'transfer')),
  ink      TEXT NOT NULL,
  sort     INTEGER NOT NULL DEFAULT 0,
  budget   INTEGER,                            -- monthly, paise
  archived INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE sms (
  id          TEXT PRIMARY KEY,
  body        TEXT NOT NULL,
  sender      TEXT,
  received_at TEXT NOT NULL,
  hash        TEXT NOT NULL UNIQUE,
  status      TEXT NOT NULL CHECK (status IN ('parsed', 'review', 'dismissed')),
  reason      TEXT,
  source      TEXT NOT NULL DEFAULT 'shortcut',
  created_at  TEXT NOT NULL
);

CREATE TABLE transactions (
  id              TEXT PRIMARY KEY,
  account_id      TEXT REFERENCES accounts (id) ON DELETE SET NULL,
  direction       TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  kind            TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'transfer', 'refund')),
  amount          INTEGER NOT NULL CHECK (amount >= 0),
  occurred_at     TEXT NOT NULL,
  merchant        TEXT,
  merchant_key    TEXT,
  counterparty    TEXT,                        -- VPA or account the money went to / came from
  category_id     TEXT REFERENCES categories (id) ON DELETE SET NULL,
  channel         TEXT,
  reference       TEXT,
  balance_after   INTEGER,
  available_limit INTEGER,
  note            TEXT,
  source          TEXT NOT NULL CHECK (source IN ('sms', 'paste', 'manual')),
  sms_id          TEXT REFERENCES sms (id) ON DELETE SET NULL,
  needs_review    INTEGER NOT NULL DEFAULT 0,
  excluded        INTEGER NOT NULL DEFAULT 0,
  transfer_group  TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE INDEX tx_occurred ON transactions (occurred_at);
CREATE INDEX tx_account ON transactions (account_id, occurred_at);
CREATE INDEX tx_reference ON transactions (reference);
CREATE INDEX tx_merchant_key ON transactions (merchant_key);

CREATE TABLE rules (
  id           TEXT PRIMARY KEY,
  merchant_key TEXT NOT NULL UNIQUE,
  category_id  TEXT REFERENCES categories (id) ON DELETE CASCADE,
  rename       TEXT,
  kind         TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE login_guard (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  failures     INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT
);

INSERT INTO login_guard (id, failures) VALUES (1, 0);

INSERT INTO categories (id, name, kind, ink, sort) VALUES
  ('food',          'Food & dining',     'expense',  'saffron',   10),
  ('groceries',     'Groceries',         'expense',  'leaf',      20),
  ('shopping',      'Shopping',          'expense',  'indigo',    30),
  ('transport',     'Transport',         'expense',  'teal',      40),
  ('fuel',          'Fuel',              'expense',  'rust',      50),
  ('bills',         'Bills & recharges', 'expense',  'slate',     60),
  ('subscriptions', 'Subscriptions',     'expense',  'plum',      70),
  ('health',        'Health',            'expense',  'rose',      80),
  ('travel',        'Travel',            'expense',  'sky',       90),
  ('education',     'Education',         'expense',  'olive',    100),
  ('home',          'Rent & home',       'expense',  'clay',     110),
  ('emi',           'EMI & loans',       'expense',  'iron',     120),
  ('insurance',     'Insurance',         'expense',  'moss',     130),
  ('people',        'People',            'expense',  'lilac',    140),
  ('cash',          'Cash withdrawal',   'expense',  'sand',     150),
  ('fees',          'Fees & charges',    'expense',  'brick',    160),
  ('other',         'Other',             'expense',  'stone',    170),
  ('salary',        'Salary',            'income',   'leaf',     200),
  ('interest',      'Interest',          'income',   'olive',    210),
  ('refund',        'Refunds & cashback','income',   'teal',     220),
  ('received',      'Money received',    'income',   'lilac',    230),
  ('investments',   'Investments',       'transfer', 'indigo',   300),
  ('card-payment',  'Card bill payment', 'transfer', 'iron',     310),
  ('self',          'Own transfers',     'transfer', 'stone',    320);
