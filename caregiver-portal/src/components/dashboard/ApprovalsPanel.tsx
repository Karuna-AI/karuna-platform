import React, { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';

export interface ApprovalRequest {
  id: string;
  type: 'grocery' | 'money' | 'order';
  description: string;
  amount?: number;
  currency?: string;
  requestedBy?: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'declined';
}

interface ApprovalsPanelProps {
  circleId: string;
  refreshSignal?: number;
}

export const ApprovalsPanel: React.FC<ApprovalsPanelProps> = ({ circleId, refreshSignal }) => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [actionId, setActionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await (api as any).getApprovals?.(circleId);
      if (res?.success && res.data) {
        setRequests(res.data.requests || []);
      }
    } catch {
      // Endpoint not yet implemented — render gracefully
    } finally {
      setIsLoading(false);
    }
  }, [circleId]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const handleAction = async (requestId: string, action: 'approve' | 'decline', description: string) => {
    setActionId(requestId);
    try {
      const res = await (api as any)[action === 'approve' ? 'approveRequest' : 'declineRequest']?.(circleId, requestId);
      if (res?.success) {
        showToast(`${action === 'approve' ? 'Approved' : 'Declined'}: ${description}`, action === 'approve' ? 'success' : 'info');
        void load();
      } else {
        showToast(res?.error || `Failed to ${action} request`, 'error');
      }
    } catch {
      showToast(`Failed to ${action} request`, 'error');
    } finally {
      setActionId(null);
    }
  };

  if (isLoading) return null;
  if (requests.length === 0) return null;

  const typeIcon: Record<string, string> = {
    grocery: '🛒',
    money: '💰',
    order: '📦',
  };

  return (
    <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <h3 className="card-title">Pending Approvals</h3>
        <span style={{
          background: 'var(--error)',
          color: 'white',
          borderRadius: '10px',
          padding: '0 8px',
          fontSize: '0.75rem',
          fontWeight: 600,
        }}>
          {requests.length}
        </span>
      </div>
      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
        These requests from your parent need your approval before Karuna can proceed.
      </p>
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {requests.map((r) => (
          <li
            key={r.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-secondary)',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              gap: '1rem',
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                <span style={{ fontSize: '1.1rem' }}>{typeIcon[r.type] || '📋'}</span>
                <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{r.description}</span>
              </div>
              {r.amount !== undefined && (
                <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                  {r.currency || '₹'}{r.amount.toLocaleString()}
                </div>
              )}
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {new Date(r.createdAt).toLocaleString()}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => handleAction(r.id, 'approve', r.description)}
                disabled={actionId === r.id}
              >
                Approve
              </button>
              <button
                className="btn btn-sm btn-secondary"
                onClick={() => handleAction(r.id, 'decline', r.description)}
                disabled={actionId === r.id}
              >
                Decline
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ApprovalsPanel;
