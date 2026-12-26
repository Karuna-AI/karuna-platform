/**
 * Medicines entered in the caregiver portal become phone reminders.
 *
 * The portal stores each medicine in vault_medications with `timing` as a text
 * array. The portal writes time-of-day words ('morning', 'morning,evening'),
 * while the phone's own sync writes clock times ('08:00, 20:00'). These pure
 * helpers turn either form into HH:MM reminder times and a local Medication
 * that the medication service can schedule.
 */

import type { Medication, MedicationFrequency, MedicationSchedule } from '../types/health';

/** Clock time used for each time-of-day word the portal offers. */
export const TIME_OF_DAY_DEFAULTS: Record<string, string> = {
  morning: '08:00',
  afternoon: '14:00',
  evening: '20:00',
  night: '22:00',
};

const TIME_LABELS: Record<string, string> = {
  '08:00': 'Morning',
  '14:00': 'Afternoon',
  '20:00': 'Evening',
  '22:00': 'Night',
};

/** A vault_medications row as the server returns it. */
export interface ServerMedicationRow {
  id: string;
  name: string;
  dosage?: string | null;
  frequency?: string | null;
  timing?: unknown;
  instructions?: string | null;
  is_active?: boolean | null;
  updated_at?: string | null;
}

/** Local medication id for a portal medicine (stable across refreshes). */
export function vaultMedicationId(serverId: string): string {
  return `vault_${serverId}`;
}

function normaliseClock(value: string): string | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/**
 * Turn a timing value into sorted, unique HH:MM times.
 * Accepts an array or a string; each part may be a clock time or a
 * time-of-day word. Unknown words are ignored.
 */
export function parseTiming(timing: unknown): string[] {
  const parts: string[] = [];
  const add = (v: unknown) => {
    if (typeof v !== 'string') return;
    for (const piece of v.split(',')) {
      const t = piece.trim().toLowerCase();
      if (t) parts.push(t);
    }
  };
  if (Array.isArray(timing)) timing.forEach(add);
  else add(timing);

  const times = new Set<string>();
  for (const part of parts) {
    const clock = normaliseClock(part) ?? TIME_OF_DAY_DEFAULTS[part] ?? null;
    if (clock) times.add(clock);
  }
  return [...times].sort();
}

function frequencyFor(count: number): MedicationFrequency {
  switch (count) {
    case 1: return 'once_daily';
    case 2: return 'twice_daily';
    case 3: return 'three_times_daily';
    case 4: return 'four_times_daily';
    default: return 'custom';
  }
}

/**
 * Map a server row to a local Medication. Returns null when the row has no
 * usable reminder time (for example an "as needed" medicine).
 */
export function toReminderMedication(row: ServerMedicationRow, nowIso: string = new Date().toISOString()): Medication | null {
  if (!row || !row.id || !row.name) return null;
  const times = parseTiming(row.timing);
  if (times.length === 0) return null;

  const id = vaultMedicationId(row.id);
  const schedule: MedicationSchedule[] = times.map((time) => ({
    id: `${id}_${time.replace(':', '')}`,
    time,
    label: TIME_LABELS[time],
  }));

  return {
    id,
    serverMedicationId: row.id,
    name: row.name,
    dosage: row.dosage || '',
    unit: 'other',
    frequency: frequencyFor(times.length),
    schedule,
    instructions: row.instructions || undefined,
    isActive: row.is_active !== false,
    startDate: nowIso.slice(0, 10),
    createdAt: nowIso,
    updatedAt: row.updated_at || nowIso,
  };
}
