import React, { useCallback, useEffect, useState } from 'react';
import api, { type RecoveryRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';

interface RecoveryRequestsProps {
  circleId: string;
  refreshSignal?: number;
}

export const RecoveryRequests: React.FC<RecoveryRequestsProps> = ({ circleId, refreshSignal }) => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<RecoveryRequest[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api.getRecoveryRequests(circleId);
    if (res.success && res.data) setRequests(res.data.requests || []);
  }, [circleId]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const handleApprove = async (userId: string, name: string) => {
    setApprovingId(userId);
    const res = await api.approveRecovery(circleId, userId);
    setApprovingId(null);
    if (res.success) {
      showToast(`Approved vault recovery for ${name}`, 'success');
      void load();
    } else {
      showToast(res.error || 'Failed to approve recovery', 'error');
    }
  };

  if (requests.length === 0) return null;

  return (
    <div className="card" style={{ borderLeft: '4px solid #f59e0b' }}>
      <h3 className="card-title" style={{ marginBottom: '0.25rem' }}>🔐 Vault Recovery Requests</h3>
      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
        Approve only if you trust this request — it lets the person reset their vault PIN and
        regain access to their saved information.
      </p>
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {requests.map((r) => (
          <li
            key={r.userId}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#fffbeb',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
            }}
          >
            <div>
              <p style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{r.name}</p>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                {r.email}
                {r.requestedAt ? ` · requested ${new Date(r.requestedAt).toLocaleString()}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleApprove(r.userId, r.name)}
              disabled={approvingId === r.userId}
              className="btn btn-sm btn-primary"
              style={{ background: '#d97706', flexShrink: 0 }}
            >
              {approvingId === r.userId ? 'Approving…' : 'Approve'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default RecoveryRequests;
