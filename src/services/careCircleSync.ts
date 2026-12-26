import AsyncStorage from '@react-native-async-storage/async-storage';
import { vaultService } from './vault';
import { secureStorageService } from './secureStorage';
import { toSyncPayload, isSyncSupported } from './vaultSyncMap';
import type { ServerMedicationRow } from './vaultReminders';
import { encryptionService } from './encryption';
import type {
  VaultMedication,
  VaultDoctor,
  VaultAppointment,
  VaultContact,
  VaultNote,
  VaultEntity,
} from '../types/vault';
import { logger } from './logger';

const log = logger.create('CareCircleSync');

export type RecoveryStatus = 'none' | 'active' | 'pending' | 'approved';

const STORAGE_KEYS = {
  CARE_CIRCLE_ID: '@karuna_care_circle_id',
  DEVICE_ID: '@karuna_device_id',
  LAST_SYNC: '@karuna_last_sync',
  PENDING_CHANGES: '@karuna_pending_changes',
  AUTH_TOKEN: '@karuna_care_auth_token',
  // This device user's role in the current circle (owner/caregiver/viewer),
  // cached from /auth/me so role-gated UI (e.g. consent) works offline. M1/M2.
  CIRCLE_ROLE: '@karuna_circle_role',
};

export type CircleRole = 'owner' | 'caregiver' | 'viewer';

const MAX_CHANGE_RETRIES = 5;

interface SyncChange {
  id: string;
  entityType: string;
  entityId: string;
  action: 'create' | 'update' | 'delete';
  data: Record<string, unknown>;
  timestamp: string;
  deviceId: string;
  retryCount?: number;
}

interface SyncResult {
  success: boolean;
  synced: number;
  conflicts: SyncChange[];
  error?: string;
}

/** Timestamp fields in either casing, as read by the merge logic. */
export interface SyncTimestamps {
  updatedAt?: string | number;
  updated_at?: string | number;
  createdAt?: string | number;
  created_at?: string | number;
}

/**
 * A remote (server-side, snake_case) row being merged into the local vault.
 * `T` is the local vault entity type; the server row may carry snake_case
 * timestamps (and extra server columns), so both timestamp casings are
 * accepted and read by mergeDecision().
 */
export type SyncableItem<T extends { id: string } = { id: string }> = T &
  SyncTimestamps & {
    created_by?: string;
  };

/** Payload shape the sync endpoint returns for applyRemoteData(). */
export interface RemoteSyncData {
  medications?: SyncableItem<VaultMedication>[];
  doctors?: SyncableItem<VaultDoctor>[];
  appointments?: SyncableItem<VaultAppointment>[];
  contacts?: SyncableItem<VaultContact>[];
  notes?: SyncableItem<VaultNote>[];
}

/** A health/vitals reading uploaded to the care circle (append-only endpoint). */
export interface HealthReadingUpload {
  dataType: string;
  value: unknown;
  unit?: string;
  measuredAt: string;
  source?: string;
  notes?: string;
}

export interface OwnedCircleSummary {
  id: string;
  name: string;
  memberCount: number;
}

export interface DeleteAccountResult {
  success: boolean;
  error?: string;
  ownedCircles?: OwnedCircleSummary[];
}

class CareCircleSyncService {
  private baseUrl: string = '';
  private deviceId: string = '';
  private careCircleId: string | null = null;
  private authToken: string | null = null;
  private ws: WebSocket | null = null;
  private pendingChanges: SyncChange[] = [];
  private syncListeners: ((event: string, data?: unknown) => void)[] = [];
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  // Whether the last REST sync reached the server. The WebSocket is only for
  // realtime nudges, so connectivity status should reflect this, not WS state
  // alone (N2 — screen showed "Offline" right after a successful sync).
  private lastSyncOk = false;
  private reconnectTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isShuttingDown = false;

  async initialize(serverUrl: string) {
    this.baseUrl = serverUrl;

    // Generate or retrieve device ID
    let deviceId = await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    if (!deviceId) {
      deviceId = `device_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      await AsyncStorage.setItem(STORAGE_KEYS.DEVICE_ID, deviceId);
    }
    this.deviceId = deviceId;

    // Load saved state
    const savedCircleId = await AsyncStorage.getItem(STORAGE_KEYS.CARE_CIRCLE_ID);
    const savedTokenResult = await secureStorageService.getCaregiverToken();
    let savedToken = savedTokenResult.success ? (savedTokenResult.token ?? null) : null;

    // One-time migration: older builds persisted the auth token in AsyncStorage,
    // but we now read it from SecureStore. If SecureStore has none yet the legacy
    // key does, adopt it and move it across so existing installs recover their
    // session (and resume syncing) without having to re-join the circle.
    if (!savedToken) {
      const legacyToken = await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
      if (legacyToken) {
        await this.setAuthToken(legacyToken);
        await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
        savedToken = legacyToken;
      }
    }

    const savedChanges = await AsyncStorage.getItem(STORAGE_KEYS.PENDING_CHANGES);

    if (savedCircleId) this.careCircleId = savedCircleId;
    if (savedToken) this.authToken = savedToken;
    if (savedChanges) {
      try {
        this.pendingChanges = JSON.parse(savedChanges);
      } catch {
        log.warn('[CareCircleSync] Corrupted pending changes, resetting');
        this.pendingChanges = [];
      }
    }

    // Wire vault mutations into the sync queue (H1): patient-entered vault data
    // now propagates to the care circle. trackChange() no-ops until a circle is
    // joined, so this is safe to register unconditionally. account/document are
    // intentionally not synced (server-side encryption + caregivers can't edit).
    vaultService.setChangeListener((kind, id, action, entity) => {
      if (!isSyncSupported(kind)) return;
      if (action === 'delete') {
        void this.trackChange(kind, id, 'delete', {});
        return;
      }
      if (!entity) return;
      const payload = toSyncPayload(kind, entity);
      if (payload) void this.trackChange(payload.entityType, id, action, payload.data);
    });

    log.debug(`[CareCircleSync] Initialized with device: ${this.deviceId}`);
  }

  // Join a care circle using invitation token
  async joinCircle(invitationToken: string): Promise<{ success: boolean; circleName?: string; error?: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/api/care/invitations/${invitationToken}/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.authToken && { Authorization: `Bearer ${this.authToken}` }),
        },
      });

      if (!response.ok) {
        const error = await response.json();
        return { success: false, error: error.error || 'Failed to join circle' };
      }

      // The accept endpoint returns { success, token, user, circle } — NOT a
      // bare circle. Earlier code read circle.id from the top level which is
      // undefined, then AsyncStorage.setItem(KEY, undefined) threw → catch
      // returned 'Network error' even though the server had accepted the
      // invitation. Extract the right fields and persist the auth token too.
      const data = await response.json();
      const circle = data.circle;
      const authToken = data.token;
      if (!circle || !circle.id) {
        console.error('[CareCircleSync] Join: unexpected accept response shape', data);
        return { success: false, error: 'Unexpected server response' };
      }
      this.careCircleId = circle.id;
      if (authToken) {
        // Persist via SecureStore (the store initialize() reads back) so the
        // write and read stores stay aligned across app restarts.
        await this.setAuthToken(authToken);
      }
      await AsyncStorage.setItem(STORAGE_KEYS.CARE_CIRCLE_ID, circle.id);

      // Connect WebSocket
      this.connectWebSocket();

      // Perform initial sync
      await this.pullFromCloud();

      return { success: true, circleName: circle.name };
    } catch (error) {
      console.error('[CareCircleSync] Join error:', error);
      return { success: false, error: 'Network error' };
    }
  }

  // Leave the current care circle
  async leaveCircle(): Promise<void> {
    this.disconnectWebSocket();
    this.careCircleId = null;
    this.pendingChanges = [];
    this.lastSyncOk = false;
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.CARE_CIRCLE_ID,
      STORAGE_KEYS.PENDING_CHANGES,
      STORAGE_KEYS.LAST_SYNC,
      STORAGE_KEYS.CIRCLE_ROLE,
    ]);
    this.notifyListeners('left_circle');
  }

  /**
   * Delete the care-circle account server-side (GDPR / App Store 5.1.1(v)).
   *
   * POST /api/care/auth/delete-account requires the current password. When the
   * user owns care circles the server responds 409 with the owned circle list
   * and requires a second, explicit confirmation
   * (confirmDeleteOwnedCircles=true) because owned circles are deleted for all
   * members.
   */
  async deleteAccount(
    password: string,
    confirmDeleteOwnedCircles = false
  ): Promise<DeleteAccountResult> {
    if (!this.authToken) {
      return { success: false, error: 'Not signed in to a care circle' };
    }
    try {
      const response = await fetch(`${this.baseUrl}/api/care/auth/delete-account`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: JSON.stringify({ password, confirmDeleteOwnedCircles }),
      });
      let data: { error?: string; ownedCircles?: OwnedCircleSummary[] } = {};
      try {
        data = await response.json();
      } catch {
        // Non-JSON response — fall through to generic error handling.
      }
      if (response.ok) return { success: true };
      if (response.status === 409 && data.ownedCircles) {
        return {
          success: false,
          error:
            data.error ||
            'You own care circles. Deleting your account permanently deletes them for all members.',
          ownedCircles: data.ownedCircles,
        };
      }
      if (response.status === 429) {
        return { success: false, error: 'Too many attempts — please try again later.' };
      }
      return { success: false, error: data.error || 'Failed to delete account' };
    } catch (error) {
      console.error('[CareCircleSync] Delete account error:', error);
      return { success: false, error: 'Network error. Please check your connection and try again.' };
    }
  }

  /**
   * Wipe all local care-circle session state after the account has been
   * deleted server-side. The auth token is dead, so it is removed from
   * SecureStore along with the circle keys in AsyncStorage.
   */
  async clearLocalSession(): Promise<void> {
    this.disconnectWebSocket();
    this.authToken = null;
    this.careCircleId = null;
    this.pendingChanges = [];
    this.lastSyncOk = false;
    await secureStorageService.deleteItem('caregiver_auth_token');
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.CARE_CIRCLE_ID,
      STORAGE_KEYS.PENDING_CHANGES,
      STORAGE_KEYS.LAST_SYNC,
      STORAGE_KEYS.CIRCLE_ROLE,
      STORAGE_KEYS.AUTH_TOKEN,
    ]);
    this.notifyListeners('account_deleted');
  }

  // Check if connected to a care circle
  isConnected(): boolean {
    return this.careCircleId !== null;
  }

  // Get current care circle ID
  getCareCircleId(): string | null {
    return this.careCircleId;
  }

    /**
   * Send dose records to the server (POST /circles/:id/adherence). An empty
   * list is fine: the first post tells the server this phone is now
   * reminding, which starts the server's missed-dose check for the circle.
   * Returns false when not in a circle or when the request fails.
   */
  async pushDoses(
    doses: { medicationId: string; scheduledTime: string; status: string; takenAt?: string }[]
  ): Promise<boolean> {
    if (!this.careCircleId || !this.authToken) return false;
    try {
      const response = await fetch(`${this.baseUrl}/api/care/circles/${this.careCircleId}/adherence`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: JSON.stringify({ doses }),
      });
      if (!response.ok) {
        log.warn(`[CareCircleSync] Dose push failed: ${response.status}`);
        return false;
      }
      return true;
    } catch (error) {
      log.warn('[CareCircleSync] Dose push error', { error: String(error) });
      return false;
    }
  }

  /**
   * The circle's medicines as the server stores them (vault_medications rows),
   * including the ones a caregiver entered in the portal. Returns null when
   * not in a circle or when the request fails, so callers keep what they have.
   */
  async fetchVaultMedications(): Promise<ServerMedicationRow[] | null> {
    if (!this.careCircleId || !this.authToken) return null;
    try {
      const response = await fetch(
        `${this.baseUrl}/api/care/circles/${this.careCircleId}/vault/medications?limit=100`,
        { headers: { Authorization: `Bearer ${this.authToken}` } }
      );
      if (!response.ok) {
        log.warn(`[CareCircleSync] Medicines fetch failed: ${response.status}`);
        return null;
      }
      const body = await response.json();
      return Array.isArray(body?.data) ? (body.data as ServerMedicationRow[]) : null;
    } catch (error) {
      log.warn('[CareCircleSync] Medicines fetch error', { error: String(error) });
      return null;
    }
  }

  /**
   * This device user's role in the current circle, from /auth/me (authoritative —
   * the server gates owner-only actions by circle membership, not the local
   * onboarding flag). Caches the result so role-gated UI works offline. Returns
   * null when not in a circle, or when the role can't be determined (no token,
   * network failure with no cache) — callers should treat unknown-in-a-circle as
   * non-owner (see consentAudience). M1/M2.
   */
  async getMyCircleRole(): Promise<CircleRole | null> {
    if (!this.careCircleId || !this.authToken) return null;
    try {
      const res = await fetch(`${this.baseUrl}/api/care/auth/me`, {
        headers: { Authorization: `Bearer ${this.authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        const circle = Array.isArray(data?.circles)
          ? data.circles.find((c: { id?: string }) => c.id === this.careCircleId)
          : null;
        const role = circle?.role as CircleRole | undefined;
        if (role) {
          await AsyncStorage.setItem(STORAGE_KEYS.CIRCLE_ROLE, role);
          return role;
        }
      }
    } catch (error) {
      log.debug(`[CareCircleSync] getMyCircleRole fetch failed, using cache: ${error}`);
    }
    // Offline / fetch miss: fall back to the last known cached role.
    const cached = await AsyncStorage.getItem(STORAGE_KEYS.CIRCLE_ROLE);
    return (cached as CircleRole | null) ?? null;
  }

  // ── Caregiver-assisted vault PIN recovery (H3) ──────────────────────────────

  private recoveryUrl(suffix: string): string {
    return `${this.baseUrl}/api/care/circles/${this.careCircleId}/recovery${suffix}`;
  }

  /**
   * Set up (or refresh) recovery escrow for the unlocked vault: wrap the DEK
   * under a fresh recovery key and escrow it to the gateway. No-op when not in a
   * circle or the vault is locked. Idempotent (server upserts). Call after unlock.
   */
  async ensureRecoveryEscrow(): Promise<{ success: boolean; error?: string }> {
    if (!this.careCircleId || !this.authToken) return { success: false, error: 'Not connected to care circle' };
    const escrow = await encryptionService.buildRecoveryEscrow();
    if (!escrow) return { success: false, error: 'Vault is locked' };
    try {
      const res = await fetch(this.recoveryUrl('/escrow'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.authToken}` },
        body: JSON.stringify(escrow),
      });
      if (!res.ok) return { success: false, error: (await res.json().catch(() => ({}))).error || 'Failed to set up recovery' };
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  }

  /** Ask the care circle to approve recovery of this device's vault PIN. */
  async requestRecovery(): Promise<{ success: boolean; error?: string }> {
    if (!this.careCircleId || !this.authToken) return { success: false, error: 'Not connected to care circle' };
    try {
      const res = await fetch(this.recoveryUrl('/request'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.authToken}` },
        body: '{}',
      });
      if (!res.ok) return { success: false, error: (await res.json().catch(() => ({}))).error || 'Failed to request recovery' };
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  }

  /** Poll recovery status while waiting for a circle member to approve. */
  async getRecoveryStatus(): Promise<RecoveryStatus> {
    if (!this.careCircleId || !this.authToken) return 'none';
    try {
      const res = await fetch(this.recoveryUrl('/status'), { headers: { Authorization: `Bearer ${this.authToken}` } });
      if (!res.ok) return 'none';
      const data = await res.json();
      return (data?.status as RecoveryStatus) || 'none';
    } catch {
      return 'none';
    }
  }

  /**
   * After approval, fetch the escrow material and re-key the vault to a new PIN.
   * Returns success only when the vault is recovered and unlocked.
   */
  async completeRecovery(newPin: string): Promise<{ success: boolean; error?: string }> {
    if (!this.careCircleId || !this.authToken) return { success: false, error: 'Not connected to care circle' };
    try {
      const res = await fetch(this.recoveryUrl('/material'), { headers: { Authorization: `Bearer ${this.authToken}` } });
      if (res.status === 403) return { success: false, error: 'Recovery not approved yet' };
      if (!res.ok) return { success: false, error: (await res.json().catch(() => ({}))).error || 'Failed to fetch recovery material' };
      const { wrappedDek, recoveryKey } = await res.json();
      if (!wrappedDek || !recoveryKey) return { success: false, error: 'Recovery material missing' };
      const ok = await encryptionService.restoreWithRecovery(wrappedDek, recoveryKey, newPin);
      if (!ok) return { success: false, error: 'Could not restore the vault from recovery material' };
      // Re-escrow under a fresh recovery key now that the PIN changed.
      await this.ensureRecoveryEscrow();
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  }

  // Current in-memory care auth token, for clients that want to attribute
  // otherwise-unauthenticated requests (e.g. AI usage logging on /api/chat,
  // /api/stt). Null when not authenticated to a circle.
  getAuthToken(): string | null {
    return this.authToken;
  }

  // Set authentication token (from caregiver login)
  async setAuthToken(token: string): Promise<void> {
    this.authToken = token;
    await secureStorageService.storeCaregiverToken(token);
  }

  // Connect to WebSocket for real-time updates
  private async fetchWsTicket(): Promise<string | null> {
    if (!this.authToken) return null;
    try {
      const r = await fetch(`${this.baseUrl}/api/care/ws-ticket`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.authToken}` },
      });
      if (!r.ok) return null;
      const data = await r.json();
      return data.ticket || null;
    } catch {
      return null;
    }
  }

  private async connectWebSocket() {
    if (!this.careCircleId || !this.authToken) return;

    this.isShuttingDown = false;
    const ticket = await this.fetchWsTicket();
    if (!ticket || this.isShuttingDown) {
      // Couldn't obtain a ticket — schedule a retry via the standard reconnect path.
      this.attemptReconnect();
      return;
    }
    const wsUrl =
      this.baseUrl.replace(/^http/, 'ws') +
      `/ws?circleId=${encodeURIComponent(this.careCircleId)}&ticket=${encodeURIComponent(ticket)}`;

    try {
      // Null out handlers on any existing ws before replacing, so onclose won't re-trigger reconnect
      if (this.ws) {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      }
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        log.debug('[CareCircleSync] WebSocket connected');
        this.reconnectAttempts = 0;

        // Auth happens via the upgrade-time ticket — no in-band auth message
        // needed. Subscribe to care circle updates.
        this.ws?.send(JSON.stringify({
          type: 'subscribe',
          circleId: this.careCircleId,
        }));

        this.notifyListeners('connected');
      };

      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          this.handleWebSocketMessage(message);
        } catch (error) {
          console.error('[CareCircleSync] Message parse error:', error);
        }
      };

      this.ws.onclose = () => {
        log.debug('[CareCircleSync] WebSocket disconnected');
        this.notifyListeners('disconnected');
        this.attemptReconnect();
      };

      this.ws.onerror = (error) => {
        console.error('[CareCircleSync] WebSocket error:', error);
      };
    } catch (error) {
      console.error('[CareCircleSync] WebSocket connection error:', error);
    }
  }

  private disconnectWebSocket() {
    this.isShuttingDown = true;
    // Cancel any pending reconnect to prevent listener accumulation
    if (this.reconnectTimeoutId !== null) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }
    if (this.ws) {
      // Null out handlers before close so onclose does not trigger another reconnect
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close();
      this.ws = null;
    }
  }

  private attemptReconnect() {
    if (this.isShuttingDown || this.reconnectAttempts >= this.maxReconnectAttempts) {
      log.debug('[CareCircleSync] Not reconnecting (shutting down or max attempts reached)');
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);

    log.debug(`[CareCircleSync] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);

    this.reconnectTimeoutId = setTimeout(() => {
      this.reconnectTimeoutId = null;
      if (this.careCircleId && !this.isShuttingDown) {
        this.connectWebSocket();
      }
    }, delay);
  }

  private handleWebSocketMessage(message: { type: string; [key: string]: unknown }) {
    switch (message.type) {
      case 'sync_update':
        // The server broadcasts {applied, conflicts, entityTypes} — NOT an inline
        // changes array (reading message.changes was always undefined). Re-pull
        // the latest circle state to apply whatever changed.
        void this.pullFromCloud();
        this.notifyListeners('sync_update', message);
        break;

      case 'health_update':
        this.notifyListeners('health_update', message);
        break;

      case 'alert':
        // Abnormal-vital / missed-medication / missed-checkin alerts. Previously
        // ignored, so the patient device got no realtime caregiver signal.
        this.notifyListeners('alert', message);
        break;

      case 'member_joined':
        this.notifyListeners('member_joined', message.member);
        break;

      case 'member_left':
        this.notifyListeners('member_left', message.memberId);
        break;

      case 'connected':
      case 'pong':
        break;

      default:
        log.debug(`[CareCircleSync] Unknown message type: ${message.type}`);
    }
  }

  // Track a local change for sync
  async trackChange(
    entityType: string,
    entityId: string,
    action: 'create' | 'update' | 'delete',
    data: Record<string, unknown>
  ): Promise<void> {
    if (!this.careCircleId) return;

    const change: SyncChange = {
      id: `change_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      entityType,
      entityId,
      action,
      data,
      timestamp: new Date().toISOString(),
      deviceId: this.deviceId,
    };

    this.pendingChanges.push(change);
    await this.savePendingChanges();

    // Try to push immediately
    this.pushToCloud();
  }

  // Push local changes to cloud
  async pushToCloud(): Promise<SyncResult> {
    if (!this.careCircleId || !this.authToken || this.pendingChanges.length === 0) {
      return { success: true, synced: 0, conflicts: [] };
    }

    try {
      const response = await fetch(`${this.baseUrl}/api/care/circles/${this.careCircleId}/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: JSON.stringify({
          changes: this.pendingChanges,
          deviceId: this.deviceId,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        return { success: false, synced: 0, conflicts: [], error: error.error };
      }

      const result = await response.json();
      const syncedCount = result.synced ?? this.pendingChanges.length;

      // Clear synced changes
      this.pendingChanges = [];
      await this.savePendingChanges();
      await AsyncStorage.setItem(STORAGE_KEYS.LAST_SYNC, new Date().toISOString());

      this.notifyListeners('push_complete', { synced: syncedCount });

      return {
        success: true,
        synced: syncedCount,
        conflicts: result.conflicts || [],
      };
    } catch (error) {
      console.error('[CareCircleSync] Push error:', error);
      // Increment retry counts; drop changes that have exceeded the cap
      this.pendingChanges = this.pendingChanges
        .map((c) => ({ ...c, retryCount: (c.retryCount ?? 0) + 1 }))
        .filter((c) => {
          if ((c.retryCount ?? 0) > MAX_CHANGE_RETRIES) {
            log.warn(`[CareCircleSync] Dropping change after max retries: ${c.id} ${c.entityType} ${c.action}`);
            return false;
          }
          return true;
        });
      await this.savePendingChanges();
      return { success: false, synced: 0, conflicts: [], error: 'Network error' };
    }
  }

  // Pull latest data from cloud
  async pullFromCloud(): Promise<SyncResult> {
    if (!this.careCircleId || !this.authToken) {
      return { success: false, synced: 0, conflicts: [], error: 'Not connected to care circle' };
    }

    try {
      const lastSync = await AsyncStorage.getItem(STORAGE_KEYS.LAST_SYNC);
      const url = new URL(`${this.baseUrl}/api/care/circles/${this.careCircleId}/sync`);
      if (lastSync) {
        url.searchParams.append('since', lastSync);
      }

      const response = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${this.authToken}`,
        },
      });

      if (!response.ok) {
        const error = await response.json();
        this.lastSyncOk = false;
        return { success: false, synced: 0, conflicts: [], error: error.error };
      }

      const data = await response.json();

      // Apply remote data to local vault
      await this.applyRemoteData(data);
      await AsyncStorage.setItem(STORAGE_KEYS.LAST_SYNC, new Date().toISOString());
      this.lastSyncOk = true;

      this.notifyListeners('pull_complete', data);

      return { success: true, synced: 1, conflicts: [] };
    } catch (error) {
      console.error('[CareCircleSync] Pull error:', error);
      this.lastSyncOk = false;
      return { success: false, synced: 0, conflicts: [], error: 'Network error' };
    }
  }

  // Full sync: push then pull
  async sync(): Promise<SyncResult> {
    // First push local changes
    const pushResult = await this.pushToCloud();
    if (!pushResult.success) {
      return pushResult;
    }

    // Then pull remote changes
    const pullResult = await this.pullFromCloud();

    return {
      success: pullResult.success,
      synced: pushResult.synced + pullResult.synced,
      conflicts: [...pushResult.conflicts, ...pullResult.conflicts],
      // Propagate the real reason (e.g. 'Not connected to care circle',
      // 'Invalid or expired token') instead of dropping it and letting the UI
      // fall back to a generic "Unable to sync".
      error: pullResult.error,
    };
  }

  /**
   * Push health readings to the cloud. Health data is NOT part of the vault
   * change-log/sync; it has a dedicated append-only endpoint that also runs the
   * abnormal-vital threshold → caregiver_alert → WebSocket-broadcast pipeline
   * server-side. Returns success/error so callers can surface or retry.
   */
  async pushHealthReadings(
    readings: HealthReadingUpload[]
  ): Promise<{ success: boolean; inserted?: number; error?: string }> {
    if (!this.careCircleId || !this.authToken) {
      return { success: false, error: 'Not connected to care circle' };
    }
    if (!readings || readings.length === 0) return { success: true, inserted: 0 };

    try {
      const response = await fetch(`${this.baseUrl}/api/care/circles/${this.careCircleId}/health`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: JSON.stringify({ readings }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        return { success: false, error: err.error || `HTTP ${response.status}` };
      }
      const data = await response.json();
      return { success: true, inserted: data.inserted };
    } catch (error) {
      console.error('[CareCircleSync] Health push error:', error);
      return { success: false, error: 'Network error' };
    }
  }

  /**
   * Push the patient's consent preferences to the care circle. The server route
   * is owner-only, which the patient (circle owner) satisfies. This keeps
   * care_circles.patient_consent in sync with the device so the server's consent
   * enforcement actually reflects the patient's choices (previously it never did
   * — the device never uploaded consent, so enforcement ran against an empty {}).
   */
  async pushConsent(consent: {
    globalDataSharing: boolean;
    consents: unknown[];
  }): Promise<{ success: boolean; error?: string }> {
    if (!this.careCircleId || !this.authToken) {
      return { success: false, error: 'Not connected to care circle' };
    }
    try {
      const response = await fetch(`${this.baseUrl}/api/care/circles/${this.careCircleId}/consent`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: JSON.stringify({ consent }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        return { success: false, error: err.error || `HTTP ${response.status}` };
      }
      return { success: true };
    } catch (error) {
      console.error('[CareCircleSync] Consent push error:', error);
      return { success: false, error: 'Network error' };
    }
  }

  // Apply remote data to local vault
  private async applyRemoteData(data: RemoteSyncData): Promise<void> {
    if (!vaultService.isUnlocked()) {
      log.debug('[CareCircleSync] Vault locked, skipping data apply');
      return;
    }

    log.debug('[CareCircleSync] Merging remote data', {
      medications: data.medications?.length || 0,
      doctors: data.doctors?.length || 0,
      appointments: data.appointments?.length || 0,
      contacts: data.contacts?.length || 0,
      notes: data.notes?.length || 0,
    });

    // Merge strategy: last-write-wins based on updatedAt timestamp
    // Remote items with newer updatedAt overwrite local; new items are added.
    // NOTE: the vault add-methods declare Omit<Entity, keyof VaultEntity>, but
    // the merge intentionally passes server timestamps through (so subsequent
    // merges compare correctly) — hence the narrow, documented assertions.
    if (data.medications) {
      await this.mergeEntities(
        data.medications,
        () => vaultService.getMedications(),
        (item) => vaultService.addMedication(item as Omit<VaultMedication, keyof VaultEntity>),
        (id: string, item) => vaultService.updateMedication(id, item),
      );
    }

    if (data.doctors) {
      await this.mergeEntities(
        data.doctors,
        () => vaultService.getDoctors(),
        (item) => vaultService.addDoctor(item as Omit<VaultDoctor, keyof VaultEntity>),
        (id: string, item) => vaultService.updateDoctor(id, item),
      );
    }

    if (data.appointments) {
      await this.mergeEntities(
        data.appointments,
        () => vaultService.getAppointments(),
        (item) => vaultService.addAppointment(item as Omit<VaultAppointment, keyof VaultEntity>),
        (id: string, item) => vaultService.updateAppointment(id, item),
      );
    }

    if (data.contacts) {
      await this.mergeEntities(
        data.contacts,
        () => vaultService.getContacts(),
        (item) => vaultService.addContact(item as Omit<VaultContact, keyof VaultEntity>),
        (id: string, item) => vaultService.updateContact(id, item),
      );
    }

    if (data.notes) {
      await this.mergeEntities(
        data.notes,
        () => vaultService.getNotes(),
        (item) => vaultService.addNote(item as Omit<VaultNote, keyof VaultEntity>),
        (_id: string, _item) => Promise.resolve(null), // Notes are append-only
      );
    }
  }

  /**
   * Last-write-wins decision for a remote item vs the local copy. Reads the
   * timestamp from EITHER snake_case (`updated_at`, as the server returns) or
   * camelCase (`updatedAt`, the local model) — the previous code only read
   * camelCase, so server `updated_at` was always undefined and remote edits
   * (e.g. a caregiver changing a medication) never overwrote the device.
   *
   * The `id` is optional here because the decision only reads timestamps;
   * callers pass full SyncableItem objects.
   */
  static mergeDecision(
    remoteItem: (SyncTimestamps & { id?: string }) | null | undefined,
    localItem: (SyncTimestamps & { id?: string }) | null | undefined
  ): 'add' | 'update' | 'skip' {
    if (!localItem) return 'add';
    const remoteTs = remoteItem?.updated_at ?? remoteItem?.updatedAt;
    const localTs = localItem?.updated_at ?? localItem?.updatedAt;
    if (remoteTs === undefined || remoteTs === null) return 'skip'; // no remote timestamp — don't clobber local
    if (localTs === undefined || localTs === null) return 'update'; // local has no timestamp — remote wins
    return new Date(remoteTs) > new Date(localTs) ? 'update' : 'skip';
  }

  // Server rows are snake_case; surface camelCase timestamps so locally-stored
  // items carry a usable updatedAt/createdAt for subsequent merges.
  private static normalizeTimestamps<T extends SyncTimestamps>(item: T): T {
    const out = { ...item };
    if (out.updated_at !== undefined && out.updatedAt === undefined) out.updatedAt = out.updated_at;
    if (out.created_at !== undefined && out.createdAt === undefined) out.createdAt = out.created_at;
    return out;
  }

  private async mergeEntities<T extends SyncableItem<VaultEntity>>(
    remoteItems: T[],
    getLocal: () => Promise<T[]>,
    addItem: (item: Omit<T, 'id'>) => Promise<unknown>,
    updateItem: (id: string, item: Partial<T>) => Promise<unknown>,
  ): Promise<void> {
    try {
      const localItems = await getLocal();
      const localMap = new Map(localItems.map(item => [item.id, item]));

      for (const remoteItem of remoteItems) {
        const localItem = localMap.get(remoteItem.id);
        const decision = CareCircleSyncService.mergeDecision(remoteItem, localItem);

        if (decision === 'add') {
          // The vault mints a fresh local id on add; the server id is dropped
          // here while server timestamps are preserved for future merges.
          const { id: _droppedId, ...rest } = remoteItem;
          await addItem(CareCircleSyncService.normalizeTimestamps(rest));
        } else if (decision === 'update') {
          const {
            id: _sameId,
            createdAt: _c1, created_at: _c2,
            createdBy: _cb1, created_by: _cb2,
            ...updates
          } = remoteItem;
          // `updates` is T minus identity/audit fields — a genuine Partial<T>.
          // The assertion bridges Omit<T, …>'s opacity to the checker for
          // generic T; it is sound because every remaining prop is from T.
          const updatePayload = CareCircleSyncService.normalizeTimestamps(updates) as Partial<T>;
          await updateItem(remoteItem.id, updatePayload);
        }
        // 'skip' → local is newer/equal or remote lacks a timestamp → keep local
      }
    } catch (error) {
      console.error('[CareCircleSync] Entity merge error:', error);
    }
  }

  private async savePendingChanges(): Promise<void> {
    await AsyncStorage.setItem(
      STORAGE_KEYS.PENDING_CHANGES,
      JSON.stringify(this.pendingChanges)
    );
  }

  // Event listeners for sync events
  addSyncListener(listener: (event: string, data?: unknown) => void): () => void {
    this.syncListeners.push(listener);
    return () => {
      this.syncListeners = this.syncListeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(event: string, data?: unknown) {
    this.syncListeners.forEach((listener) => {
      try {
        listener(event, data);
      } catch (error) {
        console.error('[CareCircleSync] Listener error:', error);
      }
    });
  }

  // Get sync status
  async getSyncStatus(): Promise<{
    connected: boolean;
    careCircleId: string | null;
    pendingChanges: number;
    lastSync: string | null;
  }> {
    const lastSync = await AsyncStorage.getItem(STORAGE_KEYS.LAST_SYNC);

    return {
      // "Connected" = we can reach the care circle. True when the realtime
      // WebSocket is open OR the last REST sync succeeded (the WS is only a
      // realtime nudge channel, so a successful sync without an open socket is
      // still "connected" — N2).
      connected:
        this.careCircleId !== null &&
        (this.ws?.readyState === WebSocket.OPEN || this.lastSyncOk),
      careCircleId: this.careCircleId,
      pendingChanges: this.pendingChanges.length,
      lastSync,
    };
  }
}

export { CareCircleSyncService };
export const careCircleSyncService = new CareCircleSyncService();
export default careCircleSyncService;
