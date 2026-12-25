import React from 'react';
import type { CaregiverAlert } from '../../types';

interface AlertsPanelProps {
  alerts: CaregiverAlert[];
  onAcknowledge: (alertId: string) => void;
  onDismiss: (alertId: string) => void;
}

const severityStyles: Record<string, { bg: string; border: string; text: string }> = {
  critical: { bg: '#fff1f0', border: '#f44336', text: '#c62828' },
  high:     { bg: '#fff3e0', border: '#ff9800', text: '#e65100' },
  medium:   { bg: '#fffde7', border: '#ffc107', text: '#f57f17' },
  low:      { bg: '#e3f2fd', border: '#2196f3', text: '#1565c0' },
};

const alertTypeIcons: Record<string, string> = {
  missed_medication: '💊',
  inactivity: '⏰',
  abnormal_vital: '❤️',
  low_adherence: '📉',
  missed_checkin: '📱',
  unwell_checkin: '🤒',
  whatsapp_unresponsive: '💬',
  approval_pending: '✅',
};

export const AlertsPanel: React.FC<AlertsPanelProps> = ({ alerts, onAcknowledge, onDismiss }) => {
  if (alerts.length === 0) {
    return (
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: '1rem' }}>Alerts</h3>
        <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
          <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '0.5rem' }}>✓</span>
          <p style={{ fontWeight: 500 }}>No active alerts</p>
          <p style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>Everything looks good!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h3 className="card-title">Alerts ({alerts.length})</h3>
        <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Active alerts require attention</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {alerts.map((alert) => {
          const s = severityStyles[alert.severity] ?? severityStyles.medium;
          const icon = alertTypeIcons[alert.alertType] || '⚠️';

          return (
            <div
              key={alert.id}
              style={{
                background: s.bg,
                borderLeft: `4px solid ${s.border}`,
                borderRadius: '0 8px 8px 0',
                padding: '1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                    <span style={{ fontSize: '1.25rem' }}>{icon}</span>
                    <span style={{ fontWeight: 600, color: s.text }}>{alert.title}</span>
                    <span style={{
                      fontSize: '0.7rem',
                      padding: '1px 6px',
                      borderRadius: '10px',
                      background: s.bg,
                      color: s.text,
                      border: `1px solid ${s.border}`,
                      fontWeight: 600,
                    }}>
                      {alert.severity.toUpperCase()}
                    </span>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '0.25rem' }}>{alert.message}</p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                    {new Date(alert.createdAt).toLocaleString()}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', marginLeft: '1rem', flexShrink: 0 }}>
                  {alert.status === 'active' && (
                    <>
                      <button
                        onClick={() => onAcknowledge(alert.id)}
                        className="btn btn-sm btn-secondary"
                      >
                        Acknowledge
                      </button>
                      <button
                        onClick={() => onDismiss(alert.id)}
                        className="btn btn-sm btn-secondary"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                  {alert.status === 'acknowledged' && (
                    <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                      Acknowledged{alert.acknowledgedByName ? ` by ${alert.acknowledgedByName}` : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AlertsPanel;
