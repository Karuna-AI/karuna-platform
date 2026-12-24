import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { OwnedCircleSummary } from '../services/api';

function EditProfileCard({ currentName, onSaved }: { currentName: string; onSaved: (name: string) => void }) {
  const { showToast } = useToast();
  const [name, setName] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim() || name.trim() === currentName) return;
    setSaving(true); setError('');
    const result = await api.updateProfile(name.trim());
    setSaving(false);
    if (result.success && result.data) {
      onSaved(result.data.name);
      showToast('Name updated.', 'success');
    } else {
      setError(result.error || 'Failed to update');
    }
  };

  return (
    <div className="form-group" style={{ marginBottom: 0 }}>
      <label className="form-label">Display name</label>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <input
          className="form-input"
          value={name}
          onChange={e => { setName(e.target.value); setError(''); }}
          placeholder="Your name"
          style={{ flex: 1 }}
        />
        <button
          className="btn btn-primary btn-sm"
          onClick={handleSave}
          disabled={saving || !name.trim() || name.trim() === currentName}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
      {error && <p style={{ color: 'var(--error)', fontSize: '0.8rem', marginTop: '0.25rem' }}>{error}</p>}
    </div>
  );
}

function ChangePasswordCard() {
  const { showToast } = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    setError('');
    if (!current || !next) { setError('All fields are required'); return; }
    if (next.length < 8) { setError('New password must be at least 8 characters'); return; }
    if (next !== confirm) { setError('Passwords do not match'); return; }
    setSaving(true);
    const result = await api.changePassword(current, next);
    setSaving(false);
    if (result.success) {
      showToast('Password changed. Please sign in again if prompted.', 'success');
      setCurrent(''); setNext(''); setConfirm('');
    } else {
      setError(result.error || 'Failed to change password');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label">Current password</label>
        <input className="form-input" type="password" value={current} onChange={e => { setCurrent(e.target.value); setError(''); }} autoComplete="current-password" />
      </div>
      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label">New password</label>
        <input className="form-input" type="password" value={next} onChange={e => { setNext(e.target.value); setError(''); }} autoComplete="new-password" placeholder="At least 8 characters" />
      </div>
      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label">Confirm new password</label>
        <input className="form-input" type="password" value={confirm} onChange={e => { setConfirm(e.target.value); setError(''); }} autoComplete="new-password" />
      </div>
      {error && <p style={{ color: 'var(--error)', fontSize: '0.8rem', margin: 0 }}>{error}</p>}
      <div>
        <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving}>
          {saving ? 'Changing…' : 'Change password'}
        </button>
      </div>
    </div>
  );
}

const NOTIF_KEY = 'karuna_notif_prefs';

type NotifPrefs = {
  missedDoseWhatsapp: boolean;
  weeklySummary: boolean;
  refillWarning: boolean;
  criticalAlerts: boolean;
};

const DEFAULT_PREFS: NotifPrefs = {
  missedDoseWhatsapp: true,
  weeklySummary: true,
  refillWarning: true,
  criticalAlerts: true,
};

function loadPrefs(): NotifPrefs {
  try {
    const raw = localStorage.getItem(NOTIF_KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULT_PREFS };
}

function ToggleRow({ label, description, checked, onChange }: {
  label: string; description: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', cursor: 'pointer', padding: '0.75rem 0', borderBottom: '1px solid var(--border)' }}>
      <div>
        <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{label}</div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>{description}</div>
      </div>
      <div
        onClick={() => onChange(!checked)}
        style={{
          position: 'relative', flexShrink: 0, width: '44px', height: '24px',
          borderRadius: '12px', background: checked ? 'var(--primary)' : 'var(--border)',
          transition: 'background 0.2s', cursor: 'pointer',
        }}
      >
        <div style={{
          position: 'absolute', top: '3px', left: checked ? '23px' : '3px',
          width: '18px', height: '18px', borderRadius: '50%', background: '#fff',
          boxShadow: '0 1px 3px rgba(0,0,0,0.3)', transition: 'left 0.2s',
        }} />
      </div>
    </label>
  );
}

/**
 * Account & privacy page — GDPR self-service:
 *  - download a full JSON export of the user's data
 *  - permanently delete the account (password-confirmed; deleting owned
 *    circles requires an explicit second confirmation)
 */
export default function Account() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [ownedCircles, setOwnedCircles] = useState<OwnedCircleSummary[] | null>(null);
  const [confirmOwned, setConfirmOwned] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotifPrefs>(loadPrefs);
  const [notifSaved, setNotifSaved] = useState(false);

  const updatePref = (key: keyof NotifPrefs) => (val: boolean) => {
    setNotifPrefs(p => ({ ...p, [key]: val }));
    setNotifSaved(false);
  };

  const saveNotifPrefs = () => {
    localStorage.setItem(NOTIF_KEY, JSON.stringify(notifPrefs));
    setNotifSaved(true);
    setTimeout(() => setNotifSaved(false), 2000);
  };

  const handleExport = async () => {
    setIsExporting(true);
    const result = await api.exportMyData();
    setIsExporting(false);
    if (!result.success || !result.data) {
      showToast(result.error || 'Export failed', 'error');
      return;
    }
    const url = URL.createObjectURL(result.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `karuna-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Your data export has been downloaded.', 'success');
  };

  const handleDelete = async () => {
    setDeleteError(null);
    if (!password) {
      setDeleteError('Enter your password to confirm deletion.');
      return;
    }
    if (!window.confirm('Permanently delete your Karuna account? This cannot be undone.')) {
      return;
    }
    setIsDeleting(true);
    const result = await api.deleteAccount(password, confirmOwned);
    setIsDeleting(false);

    if (result.success) {
      showToast('Your account and data have been deleted.', 'success');
      await logout();
      navigate('/login', { replace: true });
      return;
    }
    if (result.ownedCircles && result.ownedCircles.length > 0) {
      // 409: owned circles need an explicit second confirmation.
      setOwnedCircles(result.ownedCircles);
      setDeleteError(result.error || 'You own care circles — confirm below to delete them too.');
      return;
    }
    setDeleteError(result.error || 'Failed to delete account.');
  };

  return (
    <div className="container" style={{ maxWidth: '640px', padding: '2rem 1rem' }}>
      <h1 style={{ marginBottom: '1.5rem' }}>Account &amp; Privacy</h1>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h2 className="card-title">Profile</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {user && (
            <EditProfileCard
              currentName={user.name}
              onSaved={() => {}}
            />
          )}
          <div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Email — </span>
            <span style={{ fontSize: '0.875rem' }}>{user?.email}</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h2 className="card-title">Change password</h2>
        </div>
        <ChangePasswordCard />
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h2 className="card-title">Notification preferences</h2>
        </div>
        <div style={{ marginBottom: '0.5rem' }}>
          <ToggleRow
            label="Missed dose alerts"
            description="Get notified on WhatsApp when a medication dose is missed"
            checked={notifPrefs.missedDoseWhatsapp}
            onChange={updatePref('missedDoseWhatsapp')}
          />
          <ToggleRow
            label="Refill reminders"
            description="Alert when a medication is due for refill within 7 days"
            checked={notifPrefs.refillWarning}
            onChange={updatePref('refillWarning')}
          />
          <ToggleRow
            label="Critical health alerts"
            description="Immediate alerts for abnormal health readings or emergencies"
            checked={notifPrefs.criticalAlerts}
            onChange={updatePref('criticalAlerts')}
          />
          <ToggleRow
            label="Weekly summary"
            description="Weekly digest of adherence, check-ins, and upcoming appointments"
            checked={notifPrefs.weeklySummary}
            onChange={updatePref('weeklySummary')}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
          <button className="btn btn-primary btn-sm" onClick={saveNotifPrefs}>Save preferences</button>
          {notifSaved && <span style={{ color: 'var(--success, #16a34a)', fontSize: '0.85rem' }}>✓ Saved</span>}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h2 className="card-title">Download your data</h2>
        </div>
        <p className="text-muted" style={{ marginBottom: '1rem' }}>
          Get a JSON file with everything Karuna stores about you: your profile, circle
          memberships, and the full contents of the care circles you own (vault entries,
          health history, activity, alerts and notes). Document files are listed but not
          embedded — download those from each circle's documents section.
        </p>
        <button className="btn btn-primary" onClick={handleExport} disabled={isExporting}>
          {isExporting ? 'Preparing export…' : 'Download my data'}
        </button>
      </div>

      <div className="card" style={{ borderColor: 'var(--danger, #dc2626)' }}>
        <div className="card-header">
          <h2 className="card-title" style={{ color: 'var(--danger, #dc2626)' }}>Delete account</h2>
        </div>
        <p className="text-muted" style={{ marginBottom: '1rem' }}>
          Permanently deletes your account. Care circles you own are deleted for all
          members; in circles you only belong to, your identity is removed but the
          circle's own data stays with its members. This cannot be undone.
        </p>

        {ownedCircles && ownedCircles.length > 0 && (
          <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
            <p style={{ marginBottom: '0.5rem' }}>
              <strong>You own {ownedCircles.length} care circle{ownedCircles.length > 1 ? 's' : ''}:</strong>
            </p>
            <ul style={{ margin: '0 0 0.75rem 1.25rem' }}>
              {ownedCircles.map((c) => (
                <li key={c.id}>{c.name} ({c.memberCount} member{c.memberCount !== 1 ? 's' : ''})</li>
              ))}
            </ul>
            <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={confirmOwned}
                onChange={(e) => setConfirmOwned(e.target.checked)}
              />
              Yes, delete these circles and all their data for every member
            </label>
          </div>
        )}

        <div className="form-group" style={{ marginBottom: '1rem' }}>
          <label htmlFor="delete-password">Confirm with your password</label>
          <input
            id="delete-password"
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Current password"
            autoComplete="current-password"
          />
        </div>

        {deleteError && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{deleteError}</div>}

        <button className="btn btn-danger" onClick={handleDelete} disabled={isDeleting}>
          {isDeleting ? 'Deleting…' : 'Permanently delete my account'}
        </button>
      </div>
    </div>
  );
}
