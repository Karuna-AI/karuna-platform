/**
 * Taken / Skip on medicine reminders, and sending those answers to the server.
 *
 * - Where the phone supports notification buttons, a reminder shows "Taken"
 *   and "Skip". Pressing one records the dose.
 * - Tapping the reminder itself opens the app and asks "Did you take ...?".
 * - Doses of portal medicines are sent to the server, which tells the
 *   caregivers about missed doses. Sending also happens with nothing to send,
 *   because the first post starts the server's missed-dose check.
 *
 * Doses that fail to send stay on the phone and go with the next attempt
 * (app start, app back on screen, each care circle sync).
 */

import { Alert, AppState, AppStateStatus, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { careCircleSyncService } from './careCircleSync';
import { medicationService, MEDICATION_REMINDER_CATEGORY } from './medication';
import { logger } from './logger';

const log = logger.create('DoseReporting');

export const ACTION_TAKEN = 'TAKEN';
export const ACTION_SKIP = 'SKIP';

let sending: Promise<boolean> | null = null;
let started = false;

/** Send unsent doses of portal medicines to the server. */
export async function reportDoses(): Promise<boolean> {
  if (sending) return sending;
  const run = (async () => {
    try {
      if (!careCircleSyncService.isConnected()) return false;
      await medicationService.initialize();
      if (!medicationService.hasServerMedications()) return false;
      const pending = medicationService.getUnsyncedServerDoses();
      const ok = await careCircleSyncService.pushDoses(
        pending.map(({ doseId: _doseId, ...dose }) => dose)
      );
      if (ok) await medicationService.markDosesSynced(pending.map((d) => d.doseId));
      return ok;
    } catch (error) {
      log.warn('Sending doses failed', { error: String(error) });
      return false;
    }
  })();
  // Clear the slot only after it was set: an early return above finishes
  // before this line runs.
  sending = run;
  try {
    return await run;
  } finally {
    if (sending === run) sending = null;
  }
}

function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function record(medicationId: string, scheduleId: string, status: 'taken' | 'skipped', day: string) {
  try {
    await medicationService.initialize();
    await medicationService.recordDose(medicationId, scheduleId, status, undefined, day);
    await reportDoses();
  } catch (error) {
    // The medicine may have been removed in the portal since the reminder.
    log.warn('Recording dose failed', { error: String(error) });
  }
}

/** Handle a tap or button press on a medicine reminder. */
export async function handleReminderResponse(response: Notifications.NotificationResponse): Promise<void> {
  const data = (response?.notification?.request?.content?.data || {}) as {
    medicationId?: string;
    scheduleId?: string;
  };
  if (!data.medicationId || !data.scheduleId) return; // not a medicine reminder
  const { medicationId, scheduleId } = data;
  const day = localDate(response.notification.date || Date.now());

  if (response.actionIdentifier === ACTION_TAKEN) {
    await record(medicationId, scheduleId, 'taken', day);
    return;
  }
  if (response.actionIdentifier === ACTION_SKIP) {
    await record(medicationId, scheduleId, 'skipped', day);
    return;
  }

  // Tapped the reminder: ask in the app.
  await medicationService.initialize();
  const med = medicationService.getMedicationById(medicationId);
  if (!med) return;
  const amount = med.dosage ? ` (${med.dosage})` : '';
  Alert.alert(
    'Medicine reminder',
    `Did you take ${med.name}${amount}?`,
    [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Skip', onPress: () => void record(medicationId, scheduleId, 'skipped', day) },
      { text: 'Taken', onPress: () => void record(medicationId, scheduleId, 'taken', day) },
    ]
  );
}

function supportsButtons(): boolean {
  if (Platform.OS === 'web') return false;
  // Same guard as the notification handler in AppStateContext: notification
  // setup calls have crashed on iOS 26, so iOS 26+ uses tap-to-answer only.
  const isIOS26OrLater =
    Platform.OS === 'ios' &&
    typeof Platform.Version === 'string' &&
    parseInt(Platform.Version, 10) >= 26;
  return !isIOS26OrLater;
}

/** Start handling reminder answers and sending doses. Safe to call twice. */
export function startDoseReporting(): void {
  if (started || Platform.OS === 'web') return;
  started = true;

  if (supportsButtons()) {
    Notifications.setNotificationCategoryAsync(MEDICATION_REMINDER_CATEGORY, [
      { identifier: ACTION_TAKEN, buttonTitle: 'Taken', options: { opensAppToForeground: true } },
      { identifier: ACTION_SKIP, buttonTitle: 'Skip', options: { opensAppToForeground: true } },
    ]).catch((error) => log.warn('Reminder buttons not set', { error: String(error) }));
  }

  Notifications.addNotificationResponseReceivedListener((response) => {
    void handleReminderResponse(response);
  });

  // A reminder answered while the app was closed opens the app; pick it up once.
  try {
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      Notifications.clearLastNotificationResponse();
      void handleReminderResponse(last);
    }
  } catch (error) {
    log.warn('Reading the last reminder answer failed', { error: String(error) });
  }

  careCircleSyncService.addSyncListener((event) => {
    if (event === 'pull_complete') void reportDoses();
  });
  AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next === 'active') void reportDoses();
  });

  void reportDoses();
}
