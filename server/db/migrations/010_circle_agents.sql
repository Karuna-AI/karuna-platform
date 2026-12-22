-- Migration: circle_agents
-- Stores the personal AI agent configuration for a care circle.
-- The caregiver connects their personal agent (Claude Duet, Gemini Personal,
-- Muse, Instinct, or a custom webhook) so the WhatsApp user can trigger
-- real-world actions (book Uber, order food, refill prescriptions, etc.)
-- without the caregiver needing to be online.

CREATE TABLE IF NOT EXISTS circle_agents (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id        UUID NOT NULL REFERENCES care_circles(id) ON DELETE CASCADE,
  agent_type       VARCHAR(50) NOT NULL,   -- claude_duet | gemini_personal | muse | instinct | custom_webhook
  api_key          TEXT,                   -- encrypted at rest (TODO: use pgcrypto in prod)
  webhook_url      TEXT,                   -- for custom_webhook type
  model            VARCHAR(100),           -- e.g. claude-haiku-5-5, overrides default
  permissions      JSONB NOT NULL DEFAULT '{
    "book_rides": false,
    "order_food": false,
    "pharmacy_refills": false,
    "online_shopping": false,
    "appointments": false,
    "financial_transactions": false
  }',
  context          JSONB NOT NULL DEFAULT '{}',  -- saved accounts, preferences agent can use
  is_active        BOOLEAN NOT NULL DEFAULT true,
  last_tested_at   TIMESTAMPTZ,
  last_test_result VARCHAR(20),            -- success | failed
  created_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (circle_id)                       -- one agent config per circle
);

CREATE INDEX IF NOT EXISTS idx_circle_agents_circle ON circle_agents(circle_id);
