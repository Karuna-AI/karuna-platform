-- Add WhatsApp number and preferred language to care circles
ALTER TABLE care_circles
  ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(20),
  ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(50);
