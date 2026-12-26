/**
 * Keeps the phone's medicine reminders in step with the medicines a caregiver
 * enters in the portal.
 *
 * It refreshes once at start-up, whenever the care circle sync pulls new data
 * or the server says the circle changed, and when the app comes back to the
 * foreground. A failed fetch keeps the reminders the phone already has.
 */

import { AppState, AppStateStatus } from 'react-native';
import { careCircleSyncService } from './careCircleSync';
import { medicationService } from './medication';
import { toReminderMedication } from './vaultReminders';
import { reportDoses } from './doseReporting';
import type { Medication } from '../types/health';
import { logger } from './logger';

const log = logger.create('VaultReminders');

let running: Promise<void> | null = null;
let started = false;

/** Fetch the circle's medicines and replace the portal reminders. */
export async function refreshVaultReminders(): Promise<void> {
  // One refresh at a time: events can arrive together (pull + sync_update).
  if (running) return running;
  const run = (async () => {
    try {
      if (!careCircleSyncService.isConnected()) return;
      const rows = await careCircleSyncService.fetchVaultMedications();
      if (!rows) return;
      const meds = rows
        .map((row) => toReminderMedication(row))
        .filter((m): m is Medication => m !== null);
      await medicationService.initialize();
      await medicationService.replaceVaultMedications(meds);
      // Lets the server know this phone is reminding (starts its missed-dose
      // check) and sends any doses waiting to go.
      void reportDoses();
    } catch (error) {
      log.warn('Refresh failed', { error: String(error) });
    }
  })();
  // Clear the slot only after it was set: an early return above finishes
  // before this line runs.
  running = run;
  try {
    await run;
  } finally {
    if (running === run) running = null;
  }
}

/** Start keeping reminders in step. Safe to call more than once. */
export function startVaultReminderSync(): void {
  if (started) return;
  started = true;

  careCircleSyncService.addSyncListener((event) => {
    if (event === 'pull_complete' || event === 'sync_update') void refreshVaultReminders();
  });

  AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next === 'active') void refreshVaultReminders();
  });

  void refreshVaultReminders();
}
