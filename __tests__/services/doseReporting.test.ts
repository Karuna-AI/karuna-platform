/**
 * Taken / Skip on medicine reminders and sending doses to the server.
 *
 * Uses the real MedicationService (in-memory storage) and a stubbed care
 * circle sync, so the tests check what is recorded and what is sent.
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

jest.mock('expo-notifications', () => ({
  __esModule: true,
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('notif-1'),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  cancelAllScheduledNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  SchedulableTriggerInputTypes: { DAILY: 'DAILY' },
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
}));

jest.mock('../../src/services/auditLog', () => ({
  auditLogService: {
    log: jest.fn().mockResolvedValue(undefined),
    logVaultAccess: jest.fn().mockResolvedValue(undefined),
  },
}));

const mockAlert = jest.fn();
jest.mock('react-native', () => {
  const rn = jest.requireActual('react-native-web');
  return {
    ...rn,
    Platform: { OS: 'ios', Version: '18.0', select: (o: any) => o.ios ?? o.default },
    Alert: { alert: (...args: any[]) => mockAlert(...args) },
  };
});

const mockPushDoses = jest.fn();
let mockConnected = true;
jest.mock('../../src/services/careCircleSync', () => ({
  careCircleSyncService: {
    isConnected: () => mockConnected,
    pushDoses: (...args: any[]) => mockPushDoses(...args),
    addSyncListener: jest.fn(() => () => {}),
  },
}));

import { medicationService as svc } from '../../src/services/medication';
import { toReminderMedication } from '../../src/services/vaultReminders';
import {
  reportDoses,
  handleReminderResponse,
  ACTION_TAKEN,
  ACTION_SKIP,
} from '../../src/services/doseReporting';

const SERVER_ID = '22222222-2222-2222-2222-222222222222';
const NOW = '2026-12-26T09:00:00.000Z';

function portalMed() {
  return toReminderMedication(
    { id: SERVER_ID, name: 'Metformin', dosage: '500 mg', timing: ['morning'], is_active: true, updated_at: NOW },
    NOW
  )!;
}

function response(actionIdentifier: string, medicationId: string, scheduleId: string, date = Date.now()) {
  return {
    actionIdentifier,
    notification: { date, request: { content: { data: { medicationId, scheduleId } } } },
  } as any;
}

beforeAll(async () => {
  await svc.initialize();
});

beforeEach(async () => {
  for (const m of svc.getMedications()) await svc.deleteMedication(m.id);
  await svc.replaceVaultMedications([]);
  (svc as any).doses = [];
  mockPushDoses.mockReset();
  mockPushDoses.mockResolvedValue(true);
  mockAlert.mockReset();
  mockConnected = true;
});

describe('recordDose', () => {
  it('keeps one record per medicine and dose time, and uses the given day', async () => {
    const med = portalMed();
    await svc.replaceVaultMedications([med]);
    const sched = med.schedule[0];
    await svc.recordDose(med.id, sched.id, 'skipped', undefined, '2026-12-25');
    await svc.recordDose(med.id, sched.id, 'taken', undefined, '2026-12-25');
    const doses = (svc as any).doses.filter((d: any) => d.medicationId === med.id);
    expect(doses).toHaveLength(1);
    expect(doses[0].status).toBe('taken');
    expect(doses[0].scheduledTime.startsWith('2026-12-25T08:00:00')).toBe(true);
  });
});

describe('reportDoses', () => {
  it('sends portal doses with the server medicine id and marks them sent', async () => {
    const med = portalMed();
    await svc.replaceVaultMedications([med]);
    await svc.recordDose(med.id, med.schedule[0].id, 'taken', undefined, '2026-12-26');

    expect(await reportDoses()).toBe(true);
    const sent = mockPushDoses.mock.calls[0][0];
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ medicationId: SERVER_ID, status: 'taken' });
    expect(sent[0].takenAt).toBeTruthy();
    expect(svc.getUnsyncedServerDoses()).toEqual([]);

    mockPushDoses.mockClear();
    await reportDoses();
    expect(mockPushDoses.mock.calls[0][0]).toEqual([]);
  });

  it('keeps doses for the next try when sending fails', async () => {
    const med = portalMed();
    await svc.replaceVaultMedications([med]);
    await svc.recordDose(med.id, med.schedule[0].id, 'taken', undefined, '2026-12-26');
    mockPushDoses.mockResolvedValue(false);
    expect(await reportDoses()).toBe(false);
    expect(svc.getUnsyncedServerDoses()).toHaveLength(1);
  });

  it('posts an empty list when there is nothing to send, to start the server check', async () => {
    await svc.replaceVaultMedications([portalMed()]);
    await reportDoses();
    expect(mockPushDoses).toHaveBeenCalledWith([]);
  });

  it('sends nothing for medicines added on the phone, or when not in a circle', async () => {
    const own = await svc.addMedication({
      name: 'Vitamin D', dosage: '1', unit: 'tablet', frequency: 'once_daily',
      schedule: [{ id: 's1', time: '09:00' }], isActive: true, startDate: '2026-12-01',
    });
    await svc.recordDose(own.id, 's1', 'taken');
    expect(await reportDoses()).toBe(false);
    expect(mockPushDoses).not.toHaveBeenCalled();

    await svc.replaceVaultMedications([portalMed()]);
    mockConnected = false;
    expect(await reportDoses()).toBe(false);
    expect(mockPushDoses).not.toHaveBeenCalled();
  });
});

describe('handleReminderResponse', () => {
  it('records "taken" from the Taken button and sends it', async () => {
    const med = portalMed();
    await svc.replaceVaultMedications([med]);
    await handleReminderResponse(response(ACTION_TAKEN, med.id, med.schedule[0].id));
    const dose = (svc as any).doses.find((d: any) => d.medicationId === med.id);
    expect(dose.status).toBe('taken');
    expect(mockPushDoses).toHaveBeenCalled();
  });

  it('records "skipped" from the Skip button', async () => {
    const med = portalMed();
    await svc.replaceVaultMedications([med]);
    await handleReminderResponse(response(ACTION_SKIP, med.id, med.schedule[0].id));
    expect((svc as any).doses.find((d: any) => d.medicationId === med.id).status).toBe('skipped');
  });

  it('asks in the app when the reminder is tapped, and records the answer', async () => {
    const med = portalMed();
    await svc.replaceVaultMedications([med]);
    await handleReminderResponse(
      response('expo.modules.notifications.actions.DEFAULT', med.id, med.schedule[0].id)
    );
    expect(mockAlert).toHaveBeenCalledTimes(1);
    const [, message, buttons] = mockAlert.mock.calls[0];
    expect(message).toBe('Did you take Metformin (500 mg)?');
    const taken = buttons.find((b: any) => b.text === 'Taken');
    taken.onPress();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect((svc as any).doses.find((d: any) => d.medicationId === med.id).status).toBe('taken');
  });

  it('ignores notifications that are not medicine reminders', async () => {
    await handleReminderResponse({
      actionIdentifier: 'x',
      notification: { date: Date.now(), request: { content: { data: { checkInId: 'c1' } } } },
    } as any);
    expect(mockAlert).not.toHaveBeenCalled();
    expect(mockPushDoses).not.toHaveBeenCalled();
  });
});
