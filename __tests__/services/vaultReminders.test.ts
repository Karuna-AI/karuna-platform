/**
 * Portal medicines become phone reminders.
 *
 * Covers parsing of the portal's timing values, mapping a server row to a
 * local Medication, and MedicationService.replaceVaultMedications(), which
 * swaps the portal medicines in and out without touching medicines that were
 * added on the phone.
 */

const _store: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(_store[key] ?? null)),
    setItem: jest.fn((key: string, value: string) => { _store[key] = value; return Promise.resolve(); }),
    removeItem: jest.fn((key: string) => { delete _store[key]; return Promise.resolve(); }),
  },
}));

let notifCounter = 0;
jest.mock('expo-notifications', () => ({
  __esModule: true,
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  scheduleNotificationAsync: jest.fn(() => Promise.resolve(`notif-${++notifCounter}`)),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  cancelAllScheduledNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  SchedulableTriggerInputTypes: { DAILY: 'DAILY' },
}));

jest.mock('../../src/services/auditLog', () => ({
  auditLogService: {
    log: jest.fn().mockResolvedValue(undefined),
    logVaultAccess: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('react-native', () => {
  const rn = jest.requireActual('react-native-web');
  return { ...rn, Platform: { OS: 'ios', select: (o: any) => o.ios ?? o.default } };
});

import * as Notifications from 'expo-notifications';
import { medicationService as svc } from '../../src/services/medication';
import {
  parseTiming,
  toReminderMedication,
  vaultMedicationId,
  ServerMedicationRow,
} from '../../src/services/vaultReminders';

const NOW = '2026-12-26T09:00:00.000Z';

function row(overrides: Partial<ServerMedicationRow> = {}): ServerMedicationRow {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Metformin',
    dosage: '500 mg',
    timing: ['morning'],
    is_active: true,
    updated_at: NOW,
    ...overrides,
  };
}

describe('parseTiming', () => {
  it('maps the portal time-of-day words to clock times', () => {
    expect(parseTiming(['morning'])).toEqual(['08:00']);
    expect(parseTiming(['morning', 'evening'])).toEqual(['08:00', '20:00']);
    expect(parseTiming(['afternoon', 'night'])).toEqual(['14:00', '22:00']);
  });

  it('splits comma-joined values, as the setup wizard saves them', () => {
    expect(parseTiming(['morning,afternoon,evening'])).toEqual(['08:00', '14:00', '20:00']);
  });

  it('accepts clock times from the phone and a plain string', () => {
    expect(parseTiming(['08:00, 20:30'])).toEqual(['08:00', '20:30']);
    expect(parseTiming('9:15')).toEqual(['09:15']);
  });

  it('drops duplicates, unknown words and invalid times', () => {
    expect(parseTiming(['Morning', 'morning', 'with food', '25:00', '08:00'])).toEqual(['08:00']);
    expect(parseTiming(null)).toEqual([]);
    expect(parseTiming([])).toEqual([]);
  });
});

describe('toReminderMedication', () => {
  it('builds a local medication that keeps the server id', () => {
    const med = toReminderMedication(row({ timing: ['morning,evening'] }), NOW)!;
    expect(med.id).toBe(vaultMedicationId(row().id));
    expect(med.serverMedicationId).toBe(row().id);
    expect(med.schedule.map((s) => s.time)).toEqual(['08:00', '20:00']);
    expect(med.schedule.map((s) => s.label)).toEqual(['Morning', 'Evening']);
    expect(med.frequency).toBe('twice_daily');
    expect(med.isActive).toBe(true);
  });

  it('keeps schedule ids stable between refreshes', () => {
    const a = toReminderMedication(row(), NOW)!;
    const b = toReminderMedication(row(), '2026-12-27T09:00:00.000Z')!;
    expect(a.schedule[0].id).toBe(b.schedule[0].id);
  });

  it('returns null for a medicine with no usable time', () => {
    expect(toReminderMedication(row({ timing: ['as needed'] }), NOW)).toBeNull();
    expect(toReminderMedication(row({ timing: null }), NOW)).toBeNull();
  });

  it('marks a stopped medicine inactive', () => {
    expect(toReminderMedication(row({ is_active: false }), NOW)!.isActive).toBe(false);
  });
});

describe('MedicationService.replaceVaultMedications', () => {
  const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
  const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;

  beforeAll(async () => {
    await svc.initialize();
  });

  beforeEach(async () => {
    for (const m of svc.getMedications()) await svc.deleteMedication(m.id);
    schedule.mockClear();
    cancel.mockClear();
  });

  it('adds portal medicines and schedules one reminder per time', async () => {
    const med = toReminderMedication(row({ timing: ['morning', 'evening'] }), NOW)!;
    const result = await svc.replaceVaultMedications([med]);
    expect(result).toEqual({ added: 1, updated: 0, removed: 0 });
    expect(svc.getMedicationById(med.id)?.serverMedicationId).toBe(row().id);
    expect(schedule).toHaveBeenCalledTimes(2);
    expect(schedule.mock.calls[0][0].content.body).toBe('Time to take Metformin (500 mg)');
  });

  it('does nothing when the portal list has not changed', async () => {
    const med = toReminderMedication(row(), NOW)!;
    await svc.replaceVaultMedications([med]);
    schedule.mockClear();
    const again = await svc.replaceVaultMedications([toReminderMedication(row(), NOW)!]);
    expect(again).toEqual({ added: 0, updated: 0, removed: 0 });
    expect(schedule).not.toHaveBeenCalled();
  });

  it('reschedules a medicine whose time changed', async () => {
    await svc.replaceVaultMedications([toReminderMedication(row(), NOW)!]);
    schedule.mockClear();
    const result = await svc.replaceVaultMedications([toReminderMedication(row({ timing: ['night'] }), NOW)!]);
    expect(result.updated).toBe(1);
    expect(cancel).toHaveBeenCalled();
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(schedule.mock.calls[0][0].trigger).toMatchObject({ hour: 22, minute: 0 });
  });

  it('removes a medicine deleted in the portal and cancels its reminders', async () => {
    const med = toReminderMedication(row(), NOW)!;
    await svc.replaceVaultMedications([med]);
    const result = await svc.replaceVaultMedications([]);
    expect(result).toEqual({ added: 0, updated: 0, removed: 1 });
    expect(svc.getMedicationById(med.id)).toBeNull();
    expect(cancel).toHaveBeenCalled();
  });

  it('cancels reminders for a medicine stopped in the portal', async () => {
    await svc.replaceVaultMedications([toReminderMedication(row(), NOW)!]);
    schedule.mockClear();
    cancel.mockClear();
    await svc.replaceVaultMedications([toReminderMedication(row({ is_active: false }), NOW)!]);
    expect(schedule).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
  });

  it('leaves medicines added on the phone alone', async () => {
    const own = await svc.addMedication({
      name: 'Vitamin D',
      dosage: '1',
      unit: 'tablet',
      frequency: 'once_daily',
      schedule: [{ id: 's1', time: '09:00' }],
      isActive: true,
      startDate: '2026-12-01',
    });
    await svc.replaceVaultMedications([toReminderMedication(row(), NOW)!]);
    await svc.replaceVaultMedications([]);
    expect(svc.getMedicationById(own.id)).not.toBeNull();
  });
});
