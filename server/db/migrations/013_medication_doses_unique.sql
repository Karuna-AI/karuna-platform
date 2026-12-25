-- One row per dose: a medicine at a scheduled time.
-- The adherence sync route upserts on this key, so a phone that retries a
-- push, or sends "taken" after "missed", never creates duplicate rows or
-- duplicate caregiver alerts.

-- Remove existing duplicates first, keeping the most recently updated row.
DELETE FROM medication_doses a
 USING medication_doses b
 WHERE a.medication_id = b.medication_id
   AND a.scheduled_time = b.scheduled_time
   AND (a.updated_at, a.id) < (b.updated_at, b.id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_medication_doses_med_time
  ON medication_doses (medication_id, scheduled_time);
