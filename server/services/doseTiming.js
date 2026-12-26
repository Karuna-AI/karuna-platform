/**
 * Turns a vault_medications.timing value into HH:MM times.
 *
 * The portal saves time-of-day words ('morning', 'morning,evening'); the phone
 * saves clock times ('08:00, 20:00'). Keep TIME_OF_DAY_DEFAULTS in step with
 * src/services/vaultReminders.ts, so the phone reminds at the same time the
 * server checks.
 */

const TIME_OF_DAY_DEFAULTS = {
  morning: '08:00',
  afternoon: '14:00',
  evening: '20:00',
  night: '22:00',
};

function normaliseClock(value) {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function parseTiming(timing) {
  const parts = [];
  const add = (v) => {
    if (typeof v !== 'string') return;
    for (const piece of v.split(',')) {
      const t = piece.trim().toLowerCase();
      if (t) parts.push(t);
    }
  };
  if (Array.isArray(timing)) timing.forEach(add);
  else add(timing);

  const times = new Set();
  for (const part of parts) {
    const clock = normaliseClock(part) || TIME_OF_DAY_DEFAULTS[part] || null;
    if (clock) times.add(clock);
  }
  return [...times].sort();
}

module.exports = { parseTiming, TIME_OF_DAY_DEFAULTS };
