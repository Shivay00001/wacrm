-- ============================================================
-- 061_contact_opt_out
--
-- Broadcast opt-out. A customer who replies STOP / UNSUBSCRIBE /
-- "band karo" is flagged here and excluded from every broadcast
-- audience (dashboard + public API) until they reply START /
-- UNSTOP. The webhook writes the flag (service role); audience
-- resolution reads it. There is no per-broadcast override.
--
-- RLS: no new policy needed — the existing account-scoped policies
-- on `contacts` (migration 017) already govern who can read/write
-- these columns, exactly like every other contact column.
--
-- Idempotent — safe to re-run.
-- ============================================================

ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS opted_out BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS opted_out_at TIMESTAMPTZ;

COMMENT ON COLUMN contacts.opted_out IS
  'Broadcast opt-out: TRUE after the customer replies STOP / '
  'UNSUBSCRIBE / "band karo"; cleared by START / UNSTOP. '
  'Opted-out contacts are excluded from all broadcast audiences.';

COMMENT ON COLUMN contacts.opted_out_at IS
  'When the customer last opted out. NULL when not opted out.';

-- Audience counts filter on opted_out within an account.
CREATE INDEX IF NOT EXISTS contacts_account_opted_out_idx
  ON contacts (account_id, opted_out);
