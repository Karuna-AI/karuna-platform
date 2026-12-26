/**
 * Missed-dose check.
 *
 * Every 5 minutes, for each circle whose phone has started reporting doses,
 * it looks at each active medicine's times for today and yesterday (in the
 * circle's time zone). A dose with nothing recorded 60 minutes after its time
 * is saved as missed, and the caregivers get one alert and one email per
 * circle for the doses found in that run.
 *
 * The phone reports "taken" (and "skipped"); a "taken" that arrives late
 * still replaces the "missed" row (see the adherence route). Doses are never
 * checked before the medicine was added or before tracking started, and never
 * more than 24 hours back. Multi-instance safe via the realtime job lock.
 */

const { parseTiming } = require('./services/doseTiming');

const POLL_INTERVAL_MS = 5 * 60 * 1000;
const LOCK_TTL_MS = 4 * 60 * 1000;
const GRACE_MINUTES = 60;

let deps = null;

function initMissedDoseWorker(dependencies) {
  deps = dependencies; // { db, broadcast, realtime, resend, fromEmail }
}

async function emailCaregivers(circleId, subject, body) {
  const { db, resend, fromEmail } = deps;
  if (!resend) return;
  try {
    const { rows } = await db.query(
      `SELECT u.email, u.name
         FROM circle_members m
         JOIN users u ON u.id = m.user_id
        WHERE m.circle_id = $1 AND m.role = 'caregiver' AND m.status = 'active'
          AND u.is_active IS NOT FALSE`,
      [circleId]
    );
    for (const u of rows) {
      const firstName = (u.name || '').split(' ')[0] || 'there';
      await resend.emails.send({
        from: fromEmail,
        to: u.email,
        subject: `Karuna: ${subject}`,
        text: `Hi ${firstName},\n\n${body}\n\nOpen the caregiver portal for details.\n\n- The Karuna team`,
      });
    }
  } catch (error) {
    console.error('[MissedDoses] Caregiver email failed:', error.message);
  }
}

async function alertCircle(circleId, recipientName, doses) {
  const { db, broadcast } = deps;
  const count = doses.length;
  await db.query(
    `INSERT INTO caregiver_alerts (circle_id, alert_type, severity, title, message, data)
     VALUES ($1, 'missed_medication', $2, $3, $4, $5)`,
    [
      circleId,
      count >= 3 ? 'high' : 'medium',
      `${count} medication(s) missed`,
      `${count} scheduled medication dose(s) were not marked as taken.`,
      JSON.stringify({ missedCount: count, doses, source: 'server_check' }),
    ]
  );
  broadcast(circleId, { type: 'alert', alertType: 'missed_medication', count });

  const who = recipientName || 'Your family member';
  const list = doses.map((d) => `${d.name} (${d.localTime})`).join(', ');
  await emailCaregivers(
    circleId,
    count === 1 ? 'a medicine dose was missed' : `${count} medicine doses were missed`,
    `${who} has not marked ${list} as taken.`
  );
}

/**
 * One pass of the check. Returns the number of doses marked missed.
 * Exported so tests can run it directly with a chosen grace period.
 */
async function checkMissedDoses({ graceMinutes = GRACE_MINUTES } = {}) {
  const { db } = deps;
  const meds = await db.query(
    `SELECT vm.id, vm.circle_id, vm.name, vm.timing,
            GREATEST(vm.created_at, cc.dose_tracking_started_at) AS since,
            cc.timezone, cc.care_recipient_name
       FROM vault_medications vm
       JOIN care_circles cc ON cc.id = vm.circle_id
      WHERE cc.dose_tracking_started_at IS NOT NULL
        AND vm.is_active IS NOT FALSE`
  );

  const byCircle = new Map();
  for (const med of meds.rows) {
    const times = parseTiming(med.timing);
    if (times.length === 0) continue;
    try {
      // Today's and yesterday's slots in the circle's time zone, past the
      // grace period, after `since`, and within the last 24 hours. A slot
      // with a row already (taken, skipped, missed) is left alone; a
      // "pending" row becomes missed.
      const result = await db.query(
        `INSERT INTO medication_doses (circle_id, medication_id, scheduled_time, status, synced_from_device)
         SELECT $1, $2, s.slot, 'missed', false
           FROM (
             SELECT ((d.day + t.hhmm::time) AT TIME ZONE $4) AS slot
               FROM unnest($3::text[]) AS t(hhmm)
              CROSS JOIN (VALUES ((now() AT TIME ZONE $4)::date),
                                 ((now() AT TIME ZONE $4)::date - 1)) AS d(day)
           ) s
          WHERE s.slot <= now() - make_interval(mins => $5::int)
            AND s.slot >= GREATEST($6::timestamptz, now() - interval '24 hours')
         ON CONFLICT (medication_id, scheduled_time) DO UPDATE
           SET status = 'missed', updated_at = CURRENT_TIMESTAMP
         WHERE medication_doses.status = 'pending'
         RETURNING scheduled_time, to_char(scheduled_time AT TIME ZONE $4, 'FMHH12:MI AM') AS local_time`,
        [med.circle_id, med.id, times, med.timezone || 'Asia/Kolkata', graceMinutes, med.since]
      );
      if (result.rows.length === 0) continue;
      if (!byCircle.has(med.circle_id)) {
        byCircle.set(med.circle_id, { name: med.care_recipient_name, doses: [] });
      }
      for (const row of result.rows) {
        byCircle.get(med.circle_id).doses.push({
          medicationId: med.id,
          name: med.name,
          scheduledTime: row.scheduled_time,
          localTime: row.local_time,
        });
      }
    } catch (error) {
      console.error(`[MissedDoses] Check failed for medicine ${med.id}:`, error.message);
    }
  }

  let total = 0;
  for (const [circleId, { name, doses }] of byCircle) {
    total += doses.length;
    try {
      await alertCircle(circleId, name, doses);
    } catch (error) {
      console.error(`[MissedDoses] Alert failed for circle ${circleId}:`, error.message);
    }
  }
  return total;
}

async function runIfLeader() {
  if (await deps.realtime.acquireJobLock('missed-doses', LOCK_TTL_MS)) {
    await checkMissedDoses();
  }
}

function startMissedDoseWorker(dependencies) {
  initMissedDoseWorker(dependencies);
  // Tests call checkMissedDoses() directly; no timer churn in jest.
  if (process.env.NODE_ENV === 'test') return;
  const timer = setInterval(() => {
    runIfLeader().catch((err) => console.error('[MissedDoses] Cycle error:', err.message));
  }, POLL_INTERVAL_MS);
  timer.unref();
  console.log('[MissedDoses] Worker started (5 min cycle)');
}

module.exports = {
  startMissedDoseWorker,
  initMissedDoseWorker,
  checkMissedDoses,
  GRACE_MINUTES,
};
