import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AdminAccount } from '../types';

interface CreateAdminForm {
  name: string;
  email: string;
  role: 'admin' | 'support';
}

interface AdminWithPending extends AdminAccount {
  invite_pending?: boolean;
}

export default function AdminManagement() {
  const { admin } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [admins, setAdmins] = useState<AdminWithPending[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState<CreateAdminForm>({ name: '', email: '', role: 'admin' });
  const [createError, setCreateError] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  useEffect(() => {
    if (admin?.role !== 'super_admin') navigate('/', { replace: true });
  }, [admin, navigate]);

  const loadAdmins = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();
    setIsLoading(true);
    setLoadError('');
    const result = await api.getAdmins();
    if (abortRef.current?.signal.aborted) return;
    if (result.success) {
      setAdmins(result.data.admins ?? []);
    } else {
      setLoadError(result.error || 'Failed to load admins');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => { loadAdmins(); }, [loadAdmins]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!createForm.name.trim() || !createForm.email.trim()) {
      setCreateError('Name and email are required.');
      return;
    }
    setIsCreating(true);
    const result = await api.createAdmin({
      name: createForm.name.trim(),
      email: createForm.email.trim(),
      role: createForm.role,
    });
    setIsCreating(false);
    if (result.success) {
      setShowCreateModal(false);
      setCreateForm({ name: '', email: '', role: 'admin' });
      loadAdmins();
      showToast('Admin created — invite email sent', 'success');
    } else {
      setCreateError(result.error || 'Failed to create admin.');
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const result = await api.deleteAdmin(id);
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (result.success) {
      loadAdmins();
      showToast('Admin deleted', 'success');
    } else {
      showToast(result.error || 'Failed to delete admin', 'error');
    }
  };

  const handleResendInvite = async (id: string) => {
    setResendingId(id);
    const result = await api.resendInvite(id);
    setResendingId(null);
    if (result.success) {
      showToast('Invite resent', 'success');
    } else {
      showToast(result.error || 'Failed to resend invite', 'error');
    }
  };

  const roleBadge = (role: AdminAccount['role']) => {
    if (role === 'super_admin') return <span className="badge badge-error">super admin</span>;
    if (role === 'admin') return <span className="badge badge-info">admin</span>;
    return <span className="badge">support</span>;
  };

  const formatDate = (dateStr: string | undefined) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  if (admin?.role !== 'super_admin') return null;

  const confirmTarget = confirmDeleteId ? admins.find(a => a.id === confirmDeleteId) : null;

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="page-title">Admin Management</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem', fontSize: '0.875rem' }}>
            Manage who has access to this portal
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
          + Invite Admin
        </button>
      </div>

      <div className="card">
        {isLoading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : loadError ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--error, #e53e3e)' }}>
            <p>{loadError}</p>
            <button className="btn btn-secondary" onClick={loadAdmins} style={{ marginTop: '1rem' }}>Retry</button>
          </div>
        ) : admins.length === 0 ? (
          <div className="empty-state">
            <p>No admin accounts found</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 500 }}>
                      {a.name}
                      {a.id === admin?.id && (
                        <span style={{ marginLeft: '0.5rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>(you)</span>
                      )}
                    </td>
                    <td>{a.email}</td>
                    <td>{roleBadge(a.role)}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatDate(a.created_at)}</td>
                    <td>
                      {a.invite_pending ? (
                        <span style={{ fontSize: '0.75rem', color: '#d97706', fontWeight: 500 }}>Invite pending</span>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 500 }}>Active</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                        {a.invite_pending && a.id !== admin?.id && (
                          <button
                            className="btn btn-secondary"
                            style={{ fontSize: '0.75rem', padding: '0.25rem 0.75rem' }}
                            onClick={() => handleResendInvite(a.id)}
                            disabled={resendingId === a.id}
                          >
                            {resendingId === a.id ? 'Sending…' : 'Resend invite'}
                          </button>
                        )}
                        {a.id !== admin?.id && (
                          <button
                            className="btn"
                            style={{ fontSize: '0.75rem', padding: '0.25rem 0.75rem', color: '#ef4444', border: '1px solid #ef4444', background: 'transparent' }}
                            onClick={() => setConfirmDeleteId(a.id)}
                            disabled={deletingId === a.id}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create modal */}
      {showCreateModal && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowCreateModal(false); }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '480px', margin: '1rem' }}>
            <h2 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Invite Admin</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
              An invite email will be sent with a link to set their own password.
            </p>
            <form onSubmit={handleCreateSubmit}>
              <div className="form-group">
                <label className="form-label">Name *</label>
                <input
                  type="text"
                  className="form-input"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email *</label>
                <input
                  type="email"
                  className="form-input"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Role *</label>
                <select
                  className="form-select"
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as 'admin' | 'support' })}
                >
                  <option value="admin">Admin — full access except super admin actions</option>
                  <option value="support">Support — read-only access</option>
                </select>
              </div>
              {createError && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{createError}</div>}
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setShowCreateModal(false); setCreateError(''); }} disabled={isCreating}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isCreating}>
                  {isCreating ? 'Sending invite…' : 'Send invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {confirmDeleteId && confirmTarget && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onClick={(e) => { if (e.target === e.currentTarget) setConfirmDeleteId(null); }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '400px', margin: '1rem' }}>
            <h2 style={{ marginTop: 0, marginBottom: '0.75rem', fontSize: '1.1rem' }}>Delete admin?</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
              <strong>{confirmTarget.name}</strong> ({confirmTarget.email}) will lose all access immediately. This cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setConfirmDeleteId(null)} disabled={!!deletingId}>
                Cancel
              </button>
              <button
                className="btn"
                style={{ background: '#ef4444', color: '#fff', border: 'none' }}
                onClick={() => handleDelete(confirmDeleteId)}
                disabled={!!deletingId}
              >
                {deletingId ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
