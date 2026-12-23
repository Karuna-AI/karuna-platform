-- Add stock count tracking to vault_medications
ALTER TABLE vault_medications
  ADD COLUMN IF NOT EXISTS stock_count INTEGER,
  ADD COLUMN IF NOT EXISTS stock_unit VARCHAR(50); -- tablets, ml, strips, etc.
