/**
 * @jest-environment node
 *
 * Real PostgreSQL tests for the dose and daily check-in sync routes that feed
 * caregiver alerts (server/routes/monitoring.js).
 *
 * GATED: runs only with RUN_REALDB_TESTS=1 (see jest.config.js), against a
 * migrated karuna_test database (server/db/init.sql, admin_tables.sql, then
 * server/db/migrations/run.js).
 */

import supertest from 'supertest';

let req: ReturnType<typeof supertest>;
let db: any;
let token: string;
let circleId: string;
let otherCircleId: string;
let medicationId: string;
let otherMedicationId: string;

const EMAIL = `owner-${Date.now()}@monitoring.realtest.karuna`;

beforeAll(async () => {
  if (!process.env.DATABASE_URL) {
    const host = process.env.DB_HOST || 'localhost';
    const port = process.env.DB_PORT || '5432';
    const user = process.env.DB_USER || 'karuna_test';
    const pass = process.env.DB_PASSWORD || 'test_password';
    const name = process.env.DB_NAME || 'karuna_test';
    process.env.DATABASE_URL = `postgresql://${user}:${pass}@${host}:${port}/${name}`;
  }
  process.env.JWT_SECRET = 'realdb-test-jwt-secret-at-least-32ch!!';
  process.env.ADMIN_JWT_SECRET = 'realdb-test-admin-jwt-secret-32ch!!';
  process.env.NODE_ENV = 'test';
  process.env.VAULT_ENCRYPTION_KEY = 'a'.repeat(64);
  delete process.env.RESEND_API_KEY; // never send real email from tests

  db = require('../../server/db');
  const express = require('../../server/node_modules/express');
  const jwt = require('../../server/node_modules/jsonwebtoken');
  const { router } = require('../../server/careCircle');

  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/care', router);
  req = supertest(app);

  // Let careCircle.js finish its module-level table setup.
  await new Promise((r) => setTimeout(r, 500));

  const user = await db.query(
    `INSERT INTO users (email, password_hash, name, is_verified, token_version)
     VALUES ($1, 'x', 'Test Owner', true, 1) RETURNING id, email, name, token_version`,
    [EMAIL]
  );
  const u = user.rows[0];
  token = jwt.sign(
    { id: u.id, email: u.email, name: u.name, tv: u.token_version },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  const c1 = await db.query(
    `INSERT INTO care_circles (name, care_recipient_name) VALUES ('MonitorTest A', 'Aai') RETURNING id`
  );
  const c2 = await db.query(
    `INSERT INTO care_circles (name, care_recipient_name) VALUES ('MonitorTest B', 'Other') RETURNING id`
  );
  circleId = c1.rows[0].id;
  otherCircleId = c2.rows[0].id;

  await db.query(
    `INSERT INTO circle_members (circle_id, user_id, role, status) VALUES ($1, $2, 'owner', 'active')`,
    [circleId, u.id]
  );

  const m1 = await db.query(
    `INSERT INTO vault_medications (circle_id, name, dosage, timing) VALUES ($1, 'Metformin', '500 mg', ARRAY['08:00']) RETURNING id`,
    [circleId]
  );
  const m2 = await db.query(
    `INSERT INTO vault_medications (circle_id, name, dosage, timing) VALUES ($1, 'Other med', '1 tab', ARRAY['09:00']) RETURNING id`,
    [otherCircleId]
  );
  medicationId = m1.rows[0].id;
  otherMedicationId = m2.rows[0].id;
}, 30_000);

afterAll(async () => {
  await db.query(`DELETE FROM caregiver_alerts WHERE circle_id = ANY($1)`, [[circleId, otherCircleId]]);
  await db.query(`DELETE FROM care_circles WHERE id = ANY($1)`, [[circleId, otherCircleId]]);
  await db.query(`DELETE FROM users WHERE email = $1`, [EMAIL]);
  await db.close();
}, 15_000);

const auth = () => ({ Authorization: `Bearer ${token}` });

async function alertCount(type: string): Promise<number> {
  const r = await db.query(
    `SELECT count(*)::int AS n FROM caregiver_alerts WHERE circle_id = $1 AND alert_type = $2`,
    [circleId, type]
  );
  return r.rows[0].n;
}

async function doseRows(scheduledTime: string) {
  const r = await db.query(
    `SELECT status FROM medication_doses WHERE medication_id = $1 AND scheduled_time = $2`,
    [medicationId, scheduledTime]
  );
  return r.rows;
}

describe('POST /circles/:circleId/adherence (real DB)', () => {
  const dayOne = '2026-12-26T08:00:00+05:30';
  const dayTwo = '2026-12-27T08:00:00+05:30';

  it('creates one row and one alert for a missed dose, and nothing more on retry', async () => {
    const body = { doses: [{ medicationId, scheduledTime: dayOne, status: 'missed' }] };

    const first = await req.post(`/api/care/circles/${circleId}/adherence`).set(auth()).send(body);
    expect(first.status).toBe(200);
    const tracked = await db.query(`SELECT dose_tracking_started_at FROM care_circles WHERE id = $1`, [circleId]);
    expect(tracked.rows[0].dose_tracking_started_at).not.toBeNull();
    expect(await doseRows(dayOne)).toHaveLength(1);
    expect(await alertCount('missed_medication')).toBe(1);

    const retry = await req.post(`/api/care/circles/${circleId}/adherence`).set(auth()).send(body);
    expect(retry.status).toBe(200);
    expect(await doseRows(dayOne)).toHaveLength(1);
    expect(await alertCount('missed_medication')).toBe(1);
  });

  it('lets "taken" replace "missed"', async () => {
    const res = await req
      .post(`/api/care/circles/${circleId}/adherence`)
      .set(auth())
      .send({ doses: [{ medicationId, scheduledTime: dayOne, status: 'taken', takenAt: '2026-12-26T09:10:00+05:30' }] });
    expect(res.status).toBe(200);
    expect((await doseRows(dayOne))[0].status).toBe('taken');
  });

  it('never lets "missed" overwrite "taken"', async () => {
    await req
      .post(`/api/care/circles/${circleId}/adherence`)
      .set(auth())
      .send({ doses: [{ medicationId, scheduledTime: dayTwo, status: 'taken', takenAt: '2026-12-27T08:05:00+05:30' }] });
    const late = await req
      .post(`/api/care/circles/${circleId}/adherence`)
      .set(auth())
      .send({ doses: [{ medicationId, scheduledTime: dayTwo, status: 'missed' }] });
    expect(late.status).toBe(200);
    expect((await doseRows(dayTwo))[0].status).toBe('taken');
    expect(await alertCount('missed_medication')).toBe(1);
  });

  it('ignores a medicine that belongs to another circle', async () => {
    const res = await req
      .post(`/api/care/circles/${circleId}/adherence`)
      .set(auth())
      .send({ doses: [{ medicationId: otherMedicationId, scheduledTime: dayOne, status: 'missed' }] });
    expect(res.status).toBe(200);
    expect(res.body.synced).toBe(0);
    const r = await db.query(`SELECT count(*)::int AS n FROM medication_doses WHERE medication_id = $1`, [otherMedicationId]);
    expect(r.rows[0].n).toBe(0);
  });
});

describe('POST /circles/:circleId/checkins (real DB)', () => {
  it('alerts once on an unanswered daily check-in, and not again on retry', async () => {
    const body = {
      checkins: [{
        type: 'daily_checkin',
        message: 'How are you today?',
        response: 'no_response',
        triggeredBy: { scheduledFor: '2026-12-26T10:00:00+05:30' },
      }],
    };

    const first = await req.post(`/api/care/circles/${circleId}/checkins`).set(auth()).send(body);
    expect(first.status).toBe(200);
    expect(first.body.synced).toBe(1);
    expect(await alertCount('missed_checkin')).toBe(1);

    const retry = await req.post(`/api/care/circles/${circleId}/checkins`).set(auth()).send(body);
    expect(retry.status).toBe(200);
    expect(retry.body.synced).toBe(0);
    expect(await alertCount('missed_checkin')).toBe(1);
  });

  it('raises an unwell_checkin alert when the answer is "not well"', async () => {
    const res = await req
      .post(`/api/care/circles/${circleId}/checkins`)
      .set(auth())
      .send({
        checkins: [{
          type: 'daily_checkin',
          message: 'How are you today?',
          response: 'negative',
          respondedAt: '2026-12-27T10:05:00+05:30',
          triggeredBy: { scheduledFor: '2026-12-27T10:00:00+05:30' },
        }],
      });
    expect(res.status).toBe(200);
    expect(await alertCount('unwell_checkin')).toBe(1);
  });
});
