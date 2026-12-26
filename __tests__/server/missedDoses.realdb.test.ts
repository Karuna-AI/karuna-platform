/**
 * @jest-environment node
 *
 * Real PostgreSQL tests for the server-side missed-dose check
 * (server/missedDoseWorker.js).
 *
 * GATED: runs only with RUN_REALDB_TESTS=1 (see jest.config.js), against a
 * migrated karuna_test database (server/db/init.sql, admin_tables.sql, then
 * server/db/migrations/run.js).
 *
 * Times are built from the database clock in the circle's time zone, so the
 * tests pass at any hour.
 */

let db: any;
let worker: any;
let circleId: string;
let untrackedCircleId: string;
let caregiverEmail: string;
const sent: any[] = [];
const broadcasts: any[] = [];
const TZ = 'Asia/Kolkata';
const STAMP = Date.now();

async function clockMinutesAgo(minutes: number): Promise<string> {
  const r = await db.query(
    `SELECT to_char((now() - make_interval(mins => $1::int)) AT TIME ZONE $2, 'HH24:MI') AS t`,
    [minutes, TZ]
  );
  return r.rows[0].t;
}

async function addMedicine(circle: string, name: string, timing: string[], addedMinutesAgo = 3 * 24 * 60) {
  const r = await db.query(
    `INSERT INTO vault_medications (circle_id, name, dosage, timing, created_at)
     VALUES ($1, $2, '1 tab', $3, now() - make_interval(mins => $4::int)) RETURNING id`,
    [circle, name, timing, addedMinutesAgo]
  );
  return r.rows[0].id as string;
}

async function doses(medicationId: string) {
  const r = await db.query(
    `SELECT status, synced_from_device FROM medication_doses WHERE medication_id = $1 ORDER BY scheduled_time`,
    [medicationId]
  );
  return r.rows;
}

async function alertCount(circle: string): Promise<number> {
  const r = await db.query(
    `SELECT count(*)::int AS n FROM caregiver_alerts WHERE circle_id = $1 AND alert_type = 'missed_medication'`,
    [circle]
  );
  return r.rows[0].n;
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL) {
    const host = process.env.DB_HOST || 'localhost';
    const port = process.env.DB_PORT || '5432';
    const user = process.env.DB_USER || 'karuna_test';
    const pass = process.env.DB_PASSWORD || 'test_password';
    const name = process.env.DB_NAME || 'karuna_test';
    process.env.DATABASE_URL = `postgresql://${user}:${pass}@${host}:${port}/${name}`;
  }
  process.env.NODE_ENV = 'test';

  db = require('../../server/db');
  worker = require('../../server/missedDoseWorker');
  worker.initMissedDoseWorker({
    db,
    broadcast: (circle: string, event: any) => broadcasts.push({ circle, event }),
    realtime: { acquireJobLock: async () => true },
    resend: { emails: { send: async (msg: any) => { sent.push(msg); return { id: 'test' }; } } },
    fromEmail: 'alerts@test.karuna',
  });

  const c1 = await db.query(
    `INSERT INTO care_circles (name, care_recipient_name, timezone, dose_tracking_started_at)
     VALUES ('MissedDose A', 'Aai', $1, now() - interval '3 days') RETURNING id`,
    [TZ]
  );
  const c2 = await db.query(
    `INSERT INTO care_circles (name, care_recipient_name, timezone)
     VALUES ('MissedDose B', 'Other', $1) RETURNING id`,
    [TZ]
  );
  circleId = c1.rows[0].id;
  untrackedCircleId = c2.rows[0].id;

  caregiverEmail = `caregiver-${STAMP}@missed.realtest.karuna`;
  const u = await db.query(
    `INSERT INTO users (email, password_hash, name, is_verified) VALUES ($1, 'x', 'Vipul K', true) RETURNING id`,
    [caregiverEmail]
  );
  await db.query(
    `INSERT INTO circle_members (circle_id, user_id, role, status) VALUES ($1, $2, 'caregiver', 'active')`,
    [circleId, u.rows[0].id]
  );
}, 30_000);

afterAll(async () => {
  await db.query(`DELETE FROM caregiver_alerts WHERE circle_id = ANY($1)`, [[circleId, untrackedCircleId]]);
  await db.query(`DELETE FROM care_circles WHERE id = ANY($1)`, [[circleId, untrackedCircleId]]);
  await db.query(`DELETE FROM users WHERE email = $1`, [caregiverEmail]);
  await db.close();
}, 15_000);

beforeEach(() => {
  sent.length = 0;
  broadcasts.length = 0;
});

describe('checkMissedDoses (real DB)', () => {
  it('marks a dose missed 60 minutes after its time, alerts once and emails the caregiver', async () => {
    const late = await clockMinutesAgo(90);
    const medId = await addMedicine(circleId, 'Metformin', [late]);

    const count = await worker.checkMissedDoses();
    expect(count).toBeGreaterThanOrEqual(1);
    expect(await doses(medId)).toEqual([{ status: 'missed', synced_from_device: false }]);
    expect(await alertCount(circleId)).toBe(1);
    expect(broadcasts.some((b) => b.circle === circleId && b.event.alertType === 'missed_medication')).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(caregiverEmail);
    expect(sent[0].text).toContain('Aai has not marked Metformin');
  });

  it('does nothing more on the next run', async () => {
    const count = await worker.checkMissedDoses();
    expect(count).toBe(0);
    expect(await alertCount(circleId)).toBe(1);
    expect(sent).toHaveLength(0);
  });

  it('leaves a dose alone while it is still inside the 60 minutes', async () => {
    const recent = await clockMinutesAgo(30);
    const medId = await addMedicine(circleId, 'Amlodipine', [recent]);
    await worker.checkMissedDoses();
    expect(await doses(medId)).toEqual([]);
  });

  it('never overwrites a dose that was taken', async () => {
    const late = await clockMinutesAgo(120);
    const medId = await addMedicine(circleId, 'Thyroxine', [late]);
    await db.query(
      `INSERT INTO medication_doses (circle_id, medication_id, scheduled_time, status, taken_at, synced_from_device)
       VALUES ($1, $2, ((now() AT TIME ZONE $3)::date + $4::time) AT TIME ZONE $3
                         - CASE WHEN ((now() AT TIME ZONE $3)::date + $4::time) AT TIME ZONE $3 > now()
                                THEN interval '1 day' ELSE interval '0' END,
               'taken', now(), true)`,
      [circleId, medId, TZ, late]
    );
    await worker.checkMissedDoses();
    expect(await doses(medId)).toEqual([{ status: 'taken', synced_from_device: true }]);
  });

  it('skips doses from before the medicine was added', async () => {
    const late = await clockMinutesAgo(90);
    const medId = await addMedicine(circleId, 'Vitamin D', [late], 30);
    await worker.checkMissedDoses();
    expect(await doses(medId)).toEqual([]);
  });

  it('ignores circles whose phone has not started reporting', async () => {
    const late = await clockMinutesAgo(90);
    const medId = await addMedicine(untrackedCircleId, 'Aspirin', [late]);
    await worker.checkMissedDoses();
    expect(await doses(medId)).toEqual([]);
    expect(await alertCount(untrackedCircleId)).toBe(0);
  });

  it('ignores a stopped medicine', async () => {
    const late = await clockMinutesAgo(100);
    const medId = await addMedicine(circleId, 'Stopped med', [late]);
    await db.query(`UPDATE vault_medications SET is_active = false WHERE id = $1`, [medId]);
    await worker.checkMissedDoses();
    expect(await doses(medId)).toEqual([]);
  });
});
