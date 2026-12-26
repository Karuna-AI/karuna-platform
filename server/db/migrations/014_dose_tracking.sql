-- Server-side missed-dose check.
--
-- timezone: the parent's local time zone, used to turn "08:00" into a real
-- moment. Every pilot family is in India, so the default is Asia/Kolkata.
--
-- dose_tracking_started_at: set the first time the parent's phone reports in
-- (POST /circles/:id/adherence). The missed-dose check only looks at circles
-- where this is set, and only at doses after it, so circles that never use
-- the phone app get no missed-dose alerts.
ALTER TABLE care_circles ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata';
ALTER TABLE care_circles ADD COLUMN IF NOT EXISTS dose_tracking_started_at TIMESTAMP WITH TIME ZONE;
