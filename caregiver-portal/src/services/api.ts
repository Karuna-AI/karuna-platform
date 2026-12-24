import axios, { AxiosInstance, AxiosError } from 'axios';
import type {
  ApiResponse,
  User,
  CareCircle,
  CareCircleMember,
  CareCircleInvitation,
  SyncData,
  LoginCredentials,
  RegisterData,
  CareCircleRole,
  VaultNote,
  HealthDataResponse,
  AdherenceResponse,
  ActivityResponse,
  AlertsResponse,
  CaregiverAlert,
  CheckinsResponse,
  DashboardData,
} from '../types';

const CSRF_COOKIE_NAME = import.meta.env.VITE_CSRF_COOKIE_NAME || 'csrf-token';

// Maps raw snake_case DB row to the camelCase CareCircle shape the UI expects.
// The list endpoint returns raw rows; the detail endpoint adds elderlyName manually.
function normalizeCareCircle(row: any): CareCircle {
  return {
    ...row,
    elderlyName: row.elderlyName ?? row.care_recipient_name,
    createdAt:   row.createdAt   ?? row.created_at,
    updatedAt:   row.updatedAt   ?? row.updated_at,
  };
}

// The notes API returns raw snake_case rows (author_name, created_at, author_id),
// and the create/update endpoints wrap the row as { success, note }. The UI reads
// camelCase (authorName, createdAt, authorId), so without this a freshly added
// note rendered as "By  on Invalid Date" with no title. Normalize both shapes.
function normalizeNote(raw: any): VaultNote {
  const row = raw?.note ?? raw;
  return {
    ...row,
    authorId:   row.authorId   ?? row.author_id,
    authorName: row.authorName ?? row.author_name,
    isResolved: row.isResolved ?? row.is_resolved ?? false,
    resolvedBy: row.resolvedBy ?? row.resolved_by,
    resolvedAt: row.resolvedAt ?? row.resolved_at,
    createdAt:  row.createdAt  ?? row.created_at,
    updatedAt:  row.updatedAt  ?? row.updated_at,
  };
}

class ApiService {
  private client: AxiosInstance;
  private token: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: `${import.meta.env.VITE_API_URL || ''}/api`,
      headers: {
        'Content-Type': 'application/json',
      },
      withCredentials: true,
      timeout: 15000,
    });

    // Add in-memory Bearer token for mobile/API fallback (not used in browser portal)
    this.client.interceptors.request.use((config) => {
      if (this.token) {
        config.headers.Authorization = `Bearer ${this.token}`;
      }

      // CSRF double-submit: send the csrf-token cookie value as a header on mutating requests
      const method = (config.method || '').toLowerCase();
      if (['post', 'put', 'patch', 'delete'].includes(method)) {
        const csrfToken = document.cookie
          .split('; ')
          .find(row => row.startsWith(`${CSRF_COOKIE_NAME}=`))
          ?.split('=')[1];
        if (csrfToken) {
          config.headers['X-CSRF-Token'] = decodeURIComponent(csrfToken);
        }
      }

      return config;
    });

    // Handle auth and timeout errors
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.code === 'ECONNABORTED') {
          return Promise.reject(new Error('Request timed out. Please check your connection.'));
        }
        if (error.response?.status === 401) {
          this.clearToken();
          window.dispatchEvent(new CustomEvent('karuna:auth:unauthorized'));
        }
        if (error.response?.status === 403) {
          const msg = (error.response.data as { error?: string })?.error ?? '';
          if (msg.toLowerCase().includes('consent')) {
            window.dispatchEvent(new CustomEvent('karuna:consent:denied', { detail: msg }));
          }
        }
        return Promise.reject(error);
      }
    );
  }

  setToken(token: string) {
    // Keep in memory only — httpOnly cookie is the primary auth mechanism in browser
    this.token = token;
  }

  clearToken() {
    this.token = null;
  }

  getToken(): string | null {
    return this.token;
  }

  async logout(): Promise<void> {
    try {
      await this.client.post('/care/auth/logout');
    } finally {
      this.clearToken();
    }
  }

  // Auth endpoints
  async register(data: RegisterData): Promise<ApiResponse<{ user: User; token: string }>> {
    try {
      const response = await this.client.post('/care/auth/register', data);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Registration failed',
      };
    }
  }

  async login(credentials: LoginCredentials): Promise<ApiResponse<{ user: User; token: string }>> {
    try {
      const response = await this.client.post('/care/auth/login', credentials);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Login failed',
      };
    }
  }

  async forgotPassword(email: string): Promise<ApiResponse<{ message: string; resetToken?: string; resetUrl?: string }>> {
    try {
      const response = await this.client.post('/care/auth/forgot-password', { email });
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to send reset email' };
    }
  }

  async resetPassword(token: string, password: string): Promise<ApiResponse<{ message: string }>> {
    try {
      const response = await this.client.post('/care/auth/reset-password', { token, password });
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to reset password' };
    }
  }

  async getProfile(): Promise<ApiResponse<User>> {
    try {
      const response = await this.client.get('/care/auth/me');
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get profile',
      };
    }
  }

  // Silent session check used on startup — treats 401 as a non-error so the
  // karuna:auth:unauthorized event is not dispatched when there is simply no
  // session yet (e.g. first visit to the login page).
  async checkSession(): Promise<ApiResponse<{ user: User; circles?: unknown; emailVerified?: boolean }>> {
    try {
      const response = await this.client.get('/care/auth/me', {
        validateStatus: (status) => status < 500,
      });
      if (response.status === 200) {
        return { success: true, data: response.data };
      }
      return { success: false };
    } catch {
      return { success: false };
    }
  }

  // Care Circle endpoints
  async createCareCircle(data: {
    name: string;
    elderlyName: string;
    whatsappNumber?: string;
    preferredLanguage?: string;
  }): Promise<ApiResponse<CareCircle>> {
    try {
      const response = await this.client.post('/care/circles', data);
      // Server returns { success: true, circle: {...} } — unwrap the nested object
      return { success: true, data: normalizeCareCircle(response.data.circle) };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to create care circle',
      };
    }
  }

  async addVaultMedication(circleId: string, data: {
    name: string;
    dosage?: string;
    frequency?: string;
    timing?: string[];
    instructions?: string;
    refillDate?: string;
    stockCount?: number;
    stockUnit?: string;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/vault/medications`, data);
      return { success: true, data: response.data.medication };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to add medication',
      };
    }
  }

  async addVaultDoctor(circleId: string, data: {
    name: string;
    specialty?: string;
    hospital?: string;
    phone?: string;
    email?: string;
    notes?: string;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/vault/doctors`, data);
      return { success: true, data: response.data.doctor };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to add doctor' };
    }
  }

  async addVaultContact(circleId: string, data: {
    name: string;
    relationship?: string;
    phone?: string;
    isPrimary?: boolean;
    isEmergency?: boolean;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/vault/contacts`, data);
      return { success: true, data: response.data.contact };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to add contact',
      };
    }
  }

  async verifyEmail(token: string): Promise<ApiResponse<{ emailVerified: boolean }>> {
    try {
      const response = await this.client.post(`/care/auth/verify-email/${token}`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Email verification failed',
      };
    }
  }

  async resendVerificationEmail(): Promise<ApiResponse<null>> {
    try {
      await this.client.post('/care/auth/resend-verification');
      return { success: true, data: null };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to resend verification email',
      };
    }
  }

  async addVaultAppointment(circleId: string, data: {
    doctorName?: string;
    purpose: string;
    date: string;
    time?: string;
    location?: string;
    notes?: string;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/vault/appointments`, data);
      return { success: true, data: response.data.appointment };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to add appointment' };
    }
  }

  async updateVaultAppointment(circleId: string, appointmentId: string, data: {
    status?: 'scheduled' | 'completed' | 'cancelled';
    doctorName?: string;
    purpose?: string;
    date?: string;
    time?: string;
    location?: string;
    notes?: string;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      const response = await this.client.put(`/care/circles/${circleId}/vault/appointments/${appointmentId}`, data);
      return { success: true, data: response.data.appointment };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to update appointment' };
    }
  }

  async deleteVaultAppointment(circleId: string, appointmentId: string): Promise<ApiResponse<null>> {
    try {
      await this.client.delete(`/care/circles/${circleId}/vault/appointments/${appointmentId}`);
      return { success: true, data: null };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to delete appointment' };
    }
  }

  async addVaultAccount(circleId: string, data: {
    name: string;
    type: string;
    institution?: string;
    accountNumber?: string;
    ifscCode?: string;
    branch?: string;
    nominee?: string;
    notes?: string;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/vault/accounts`, data);
      return { success: true, data: response.data.account };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to add account' };
    }
  }

  async addVaultDocument(circleId: string, data: {
    title: string;
    type: string;
    description?: string;
    expiryDate?: string;
    isSensitive?: boolean;
    file?: File;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      let fileData: string | undefined;
      let fileName: string | undefined;
      let fileType: string | undefined;
      let fileSize: number | undefined;

      if (data.file) {
        fileName = data.file.name;
        fileType = data.file.type;
        fileSize = data.file.size;
        fileData = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (e) => {
            const result = e.target?.result as string;
            resolve(result.includes(',') ? result.split(',')[1] : result);
          };
          reader.onerror = reject;
          reader.readAsDataURL(data.file!);
        });
      }

      const response = await this.client.post(`/care/circles/${circleId}/vault/documents`, {
        title: data.title,
        type: data.type,
        description: data.description,
        expiryDate: data.expiryDate,
        isSensitive: data.isSensitive ?? true,
        fileName,
        fileType,
        fileSize,
        fileData,
      });
      return { success: true, data: response.data.document };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to add document' };
    }
  }

  async updateVaultContact(circleId: string, contactId: string, data: {
    name?: string;
    relationship?: string;
    phone?: string;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    try {
      const response = await this.client.put(`/care/circles/${circleId}/vault/contacts/${contactId}`, data);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to update contact' };
    }
  }

  async getCareCircles(): Promise<ApiResponse<CareCircle[]>> {
    try {
      const response = await this.client.get('/care/circles');
      // Server returns raw snake_case rows — normalize to camelCase
      return { success: true, data: response.data.map(normalizeCareCircle) };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get care circles',
      };
    }
  }

  async getCareCircle(id: string): Promise<ApiResponse<CareCircle & { members: CareCircleMember[] }>> {
    try {
      const response = await this.client.get(`/care/circles/${id}`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get care circle',
      };
    }
  }

  async updateCareCircle(
    id: string,
    data: Partial<CareCircle>
  ): Promise<ApiResponse<CareCircle>> {
    try {
      const response = await this.client.put(`/care/circles/${id}`, data);
      const circle = response.data.circle || response.data;
      return { success: true, data: normalizeCareCircle(circle) };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to update care circle',
      };
    }
  }

  async deleteCareCircle(id: string): Promise<ApiResponse<void>> {
    try {
      await this.client.delete(`/care/circles/${id}`);
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to delete care circle',
      };
    }
  }

  // Invitation endpoints
  async inviteMember(
    circleId: string,
    data: { email: string; role: CareCircleRole }
  ): Promise<ApiResponse<CareCircleInvitation>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/invite`, data);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to send invitation',
      };
    }
  }

  async getCircleInvitations(circleId: string): Promise<ApiResponse<Array<{ id: string; email: string; role: string; expires_at: string; created_at: string }>>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/invitations`);
      return { success: true, data: response.data.invitations };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to load invitations' };
    }
  }

  async resendInvitation(circleId: string, invitationId: string): Promise<ApiResponse<void>> {
    try {
      await this.client.post(`/care/circles/${circleId}/invitations/${invitationId}/resend`);
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to resend invitation' };
    }
  }

  async deleteInvitation(circleId: string, invitationId: string): Promise<ApiResponse<void>> {
    try {
      await this.client.delete(`/care/circles/${circleId}/invitations/${invitationId}`);
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to delete invitation' };
    }
  }

  async acceptInvitation(token: string): Promise<ApiResponse<CareCircle>> {
    try {
      const response = await this.client.post(`/care/invitations/${token}/accept`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to accept invitation',
      };
    }
  }

  async removeMember(circleId: string, memberId: string): Promise<ApiResponse<void>> {
    try {
      await this.client.delete(`/care/circles/${circleId}/members/${memberId}`);
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to remove member',
      };
    }
  }

  async updateMemberRole(
    circleId: string,
    memberId: string,
    role: CareCircleRole
  ): Promise<ApiResponse<CareCircleMember>> {
    try {
      const response = await this.client.put(
        `/care/circles/${circleId}/members/${memberId}`,
        { role }
      );
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to update member role',
      };
    }
  }

  // Sync endpoints
  async getSyncData(circleId: string): Promise<ApiResponse<SyncData>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/sync`);
      const data = response.data;
      // Notes come back snake_case; normalize so author/date fields render.
      if (data && Array.isArray(data.notes)) {
        data.notes = data.notes.map(normalizeNote);
      }
      // Contacts come back with is_emergency (snake_case); normalize to camelCase.
      if (data && Array.isArray(data.contacts)) {
        data.contacts = data.contacts.map((c: any) => ({
          ...c,
          isEmergency: c.isEmergency ?? c.is_emergency,
        }));
      }
      // Medications: normalize snake_case fields to camelCase.
      if (data && Array.isArray(data.medications)) {
        data.medications = data.medications.map((m: any) => ({
          ...m,
          refillDate: m.refillDate ?? m.refill_date ?? undefined,
          stockCount: m.stockCount ?? m.stock_count ?? undefined,
          stockUnit: m.stockUnit ?? m.stock_unit ?? undefined,
          prescribedBy: m.prescribedBy ?? m.prescribing_doctor ?? undefined,
          createdAt: m.createdAt ?? m.created_at,
          updatedAt: m.updatedAt ?? m.updated_at,
        }));
      }
      // Documents: normalize snake_case fields to camelCase.
      if (data && Array.isArray(data.documents)) {
        data.documents = data.documents.map((d: any) => ({
          ...d,
          expiryDate: d.expiryDate ?? d.expiry_date ?? undefined,
          isSensitive: d.isSensitive ?? d.is_sensitive ?? false,
          hasFile: d.hasFile ?? d.has_file ?? false,
          createdAt: d.createdAt ?? d.created_at,
          updatedAt: d.updatedAt ?? d.updated_at,
        }));
      }
      return { success: true, data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to sync data',
      };
    }
  }

  async pushSyncChanges(
    circleId: string,
    changes: Record<string, unknown>[]
  ): Promise<ApiResponse<{ conflicts: Record<string, unknown>[] }>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/sync`, {
        changes,
      });
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to push changes',
      };
    }
  }

  // Notes endpoints
  async addNote(
    circleId: string,
    note: Omit<VaultNote, 'id' | 'authorId' | 'authorName' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiResponse<VaultNote>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/notes`, note);
      return { success: true, data: normalizeNote(response.data) };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to add note',
      };
    }
  }

  async updateNote(
    circleId: string,
    noteId: string,
    data: Partial<VaultNote>
  ): Promise<ApiResponse<VaultNote>> {
    try {
      const response = await this.client.put(
        `/care/circles/${circleId}/notes/${noteId}`,
        data
      );
      return { success: true, data: normalizeNote(response.data) };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to update note',
      };
    }
  }

  async deleteNote(circleId: string, noteId: string): Promise<ApiResponse<void>> {
    try {
      await this.client.delete(`/care/circles/${circleId}/notes/${noteId}`);
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to delete note',
      };
    }
  }

  // Dashboard endpoint (comprehensive summary)
  async getDashboard(circleId: string): Promise<ApiResponse<DashboardData>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/dashboard`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get dashboard data',
      };
    }
  }

  // Health data endpoints
  async getHealthData(circleId: string, days = 7, type?: string): Promise<ApiResponse<HealthDataResponse>> {
    try {
      const params = new URLSearchParams({ days: days.toString() });
      if (type) params.append('type', type);
      const response = await this.client.get(`/care/circles/${circleId}/health?${params}`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get health data',
      };
    }
  }

  // Medication adherence endpoints
  async getAdherence(circleId: string, days = 7): Promise<ApiResponse<AdherenceResponse>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/adherence?days=${days}`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get adherence data',
      };
    }
  }

  // Activity monitoring endpoints
  async getActivity(circleId: string, days = 7): Promise<ApiResponse<ActivityResponse>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/activity?days=${days}`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get activity data',
      };
    }
  }

  // Alerts endpoints
  async getAlerts(circleId: string, status = 'active'): Promise<ApiResponse<AlertsResponse>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/alerts?status=${status}`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get alerts',
      };
    }
  }

  async acknowledgeAlert(circleId: string, alertId: string): Promise<ApiResponse<CaregiverAlert>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/alerts/${alertId}/acknowledge`);
      return { success: true, data: response.data.alert };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to acknowledge alert',
      };
    }
  }

  async dismissAlert(circleId: string, alertId: string): Promise<ApiResponse<CaregiverAlert>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/alerts/${alertId}/dismiss`);
      return { success: true, data: response.data.alert };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to dismiss alert',
      };
    }
  }

  // Check-in endpoints
  async getCheckins(circleId: string, days = 7): Promise<ApiResponse<CheckinsResponse>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/checkins?days=${days}`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to get check-in data',
      };
    }
  }

  // ── Profile management ───────────────────────────────────────────────────
  async updateProfile(name: string): Promise<ApiResponse<{ id: string; email: string; name: string }>> {
    try {
      const response = await this.client.put('/care/auth/profile', { name });
      return { success: true, data: response.data.user };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to update profile' };
    }
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<ApiResponse<void>> {
    try {
      await this.client.post('/care/auth/change-password', { currentPassword, newPassword });
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to change password' };
    }
  }

  // ── GDPR: data export & account deletion ─────────────────────────────────
  async exportMyData(): Promise<ApiResponse<Blob>> {
    try {
      const response = await this.client.get('/care/auth/export', {
        responseType: 'blob',
        timeout: 60000,
      });
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError;
      return {
        success: false,
        error: axiosError.response?.status === 429
          ? 'Too many export requests — please try again later.'
          : 'Failed to export your data. Please try again.',
      };
    }
  }

  async deleteAccount(
    password: string,
    confirmDeleteOwnedCircles = false
  ): Promise<{ success: boolean; error?: string; ownedCircles?: OwnedCircleSummary[] }> {
    try {
      await this.client.post('/care/auth/delete-account', { password, confirmDeleteOwnedCircles });
      this.clearToken();
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string; ownedCircles?: OwnedCircleSummary[] }>;
      return {
        success: false,
        error: axiosError.response?.data?.error || 'Failed to delete account',
        ownedCircles: axiosError.response?.data?.ownedCircles,
      };
    }
  }

  // ── Vault PIN recovery (H3) ───────────────────────────────────────────────
  async getRecoveryRequests(
    circleId: string
  ): Promise<ApiResponse<{ requests: RecoveryRequest[] }>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/recovery/requests`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to get recovery requests' };
    }
  }

  async approveRecovery(circleId: string, requesterId: string): Promise<ApiResponse<void>> {
    try {
      await this.client.post(`/care/circles/${circleId}/recovery/${requesterId}/approve`);
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to approve recovery' };
    }
  }

  async getAgentConfig(circleId: string): Promise<ApiResponse<AgentConfig | null>> {
    try {
      const response = await this.client.get(`/care/circles/${circleId}/agent-config`);
      return { success: true, data: response.data.config };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to load agent config' };
    }
  }

  async saveAgentConfig(circleId: string, config: Partial<AgentConfig> & { apiKey?: string }): Promise<ApiResponse<AgentConfig>> {
    try {
      const response = await this.client.put(`/care/circles/${circleId}/agent-config`, config);
      return { success: true, data: response.data.config };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to save agent config' };
    }
  }

  async testAgentConfig(circleId: string): Promise<ApiResponse<{ message: string }>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/agent-config/test`);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Test failed' };
    }
  }

  async extractVaultFromImage(circleId: string, text: string, imageBase64?: string, mimeType?: string): Promise<ApiResponse<VaultExtractResult>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/agent/extract-vault`, { text, imageBase64, mimeType });
      return { success: true, data: response.data.extracted };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Extraction failed' };
    }
  }

  async deleteVaultItem(circleId: string, table: string, itemId: string): Promise<ApiResponse<void>> {
    try {
      await this.client.delete(`/care/circles/${circleId}/vault/${table}/${itemId}`);
      return { success: true };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to delete' };
    }
  }

  async patchVaultItem(circleId: string, table: string, itemId: string, data: Record<string, unknown>): Promise<ApiResponse<unknown>> {
    try {
      const response = await this.client.patch(`/care/circles/${circleId}/vault/${table}/${itemId}`, data);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to update' };
    }
  }

  async addVaultItem(circleId: string, table: string, data: Record<string, any>): Promise<ApiResponse<unknown>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/vault/${table}`, data);
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to add item' };
    }
  }

  async queryAgent(circleId: string, message: string, provider?: string): Promise<ApiResponse<{ reply: string; provider: string }>> {
    try {
      const response = await this.client.post(`/care/circles/${circleId}/agent/query`, { message, ...(provider ? { provider } : {}) });
      return { success: true, data: response.data };
    } catch (error) {
      const axiosError = error as AxiosError<{ error: string }>;
      return { success: false, error: axiosError.response?.data?.error || 'Failed to get a response' };
    }
  }
}

export interface RecoveryRequest {
  userId: string;
  name: string;
  email: string;
  requestedAt: string;
}

export interface OwnedCircleSummary {
  id: string;
  name: string;
  memberCount: number;
}

export interface AgentConfig {
  id?: string;
  agentType: string;
  webhookUrl?: string;
  model?: string;
  hasApiKey?: boolean;
  permissions: {
    book_rides?: boolean;
    order_food?: boolean;
    pharmacy_refills?: boolean;
    online_shopping?: boolean;
    appointments?: boolean;
    financial_transactions?: boolean;
  };
  context: Record<string, string>;
  isActive: boolean;
  lastTestedAt?: string;
  lastTestResult?: 'success' | 'failed';
}

export interface VaultExtractResult {
  intent: 'add_contact' | 'add_medication' | 'add_document' | 'add_doctor' | 'add_account' | 'unknown';
  confidence: number;
  data: Record<string, unknown>;
  explanation: string;
}

export const api = new ApiService();
export default api;
