-- Deleted entries move here instead of disappearing, so they can be restored.
CREATE TABLE deleted_transactions (
  id              TEXT PRIMARY KEY,
  account_id      TEXT,
  direction       TEXT NOT NULL,
  kind            TEXT NOT NULL,
  amount          INTEGER NOT NULL,
  occurred_at     TEXT NOT NULL,
  merchant        TEXT,
  merchant_key    TEXT,
  counterparty    TEXT,
  category_id     TEXT,
  channel         TEXT,
  reference       TEXT,
  balance_after   INTEGER,
  available_limit INTEGER,
  note            TEXT,
  source          TEXT NOT NULL,
  sms_id          TEXT,
  needs_review    INTEGER NOT NULL DEFAULT 0,
  excluded        INTEGER NOT NULL DEFAULT 0,
  transfer_group  TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  deleted_at      TEXT NOT NULL
);

CREATE INDEX deleted_tx_at ON deleted_transactions (deleted_at);
