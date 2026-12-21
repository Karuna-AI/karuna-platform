import React from 'react';
import type { ActivityLog } from '../../types';

interface ActivityMonitorProps {
  lastActivity: ActivityLog | null;
  inactivityMinutes: number | null;
  inactivityStatus: string;
  checkinResponseRate?: number;
  thresholds?: { concerningMinutes: number; alertMinutes: number };
}

const statusConfig: Record<string, { color: string; bg: string; icon: string; label: string }> = {
  active:     { color: 'var(--success)',   bg: '#e8f5e9', icon: '🟢', label: 'Active Now' },
  normal:     { color: 'var(--primary)',   bg: '#e3f2fd', icon: '🔵', label: 'Normal' },
  concerning: { color: 'var(--warning)',   bg: '#fff8e1', icon: '🟡', label: 'Concerning' },
  alert:      { color: 'var(--error)',     bg: '#ffebee', icon: '🔴', label: 'Alert' },
  unknown:    { color: 'var(--text-muted)', bg: 'var(--bg-tertiary)', icon: '⚪', label: 'Unknown' },
};

const formatInactivity = (minutes: number | null): string => {
  if (minutes === null) return 'Unknown';
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
};

const activityTypeLabels: Record<string, string> = {
  app_open: 'Opened app',
  voice_interaction: 'Voice chat',
  check_in_response: 'Check-in response',
  medication_taken: 'Took medication',
  whatsapp_reply: 'WhatsApp reply',
  vault_access: 'Accessed vault',
  settings_change: 'Changed settings',
};

const DEFAULT_THRESHOLDS = { concerningMinutes: 240, alertMinutes: 480 };

export const ActivityMonitor: React.FC<ActivityMonitorProps> = ({
  lastActivity,
  inactivityMinutes,
  inactivityStatus,
  checkinResponseRate,
  thresholds = DEFAULT_THRESHOLDS,
}) => {
  const status = statusConfig[inactivityStatus] || statusConfig.unknown;

  return (
    <div className="card">
      <h3 className="card-title" style={{ marginBottom: '1rem' }}>
        <span style={{ marginRight: '0.5rem' }}>📱</span>
        Activity Monitor
      </h3>

      <div style={{ background: status.bg, borderRadius: '8px', padding: '1rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ fontSize: '2rem' }}>{status.icon}</span>
            <div>
              <div style={{ fontWeight: 600, color: status.color }}>{status.label}</div>
              <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                Last active: {formatInactivity(inactivityMinutes)}
              </div>
            </div>
          </div>
          {inactivityStatus === 'alert' && (
            <span style={{ color: 'var(--error)', fontWeight: 500, fontSize: '0.875rem' }}>
              ⚠️ Needs Attention
            </span>
          )}
        </div>
      </div>

      {lastActivity && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem', marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Last Activity</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.25rem' }}>
              {lastActivity.activityType === 'voice_interaction' ? '🗣️' :
               lastActivity.activityType === 'medication_taken' ? '💊' :
               lastActivity.activityType === 'check_in_response' ? '✅' :
               lastActivity.activityType === 'whatsapp_reply' ? '💬' : '📱'}
            </span>
            <div>
              <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                {activityTypeLabels[lastActivity.activityType] || lastActivity.activityType}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {new Date(lastActivity.recordedAt).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}

      {checkinResponseRate !== undefined && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Check-in Response Rate</div>
            <div style={{
              fontWeight: 600,
              color: checkinResponseRate >= 80 ? 'var(--success)' :
                     checkinResponseRate >= 50 ? 'var(--warning)' : 'var(--error)',
            }}>
              {checkinResponseRate}%
            </div>
          </div>
          <div style={{ background: 'var(--bg-tertiary)', borderRadius: '999px', height: '8px' }}>
            <div
              style={{
                height: '8px',
                borderRadius: '999px',
                background: checkinResponseRate >= 80 ? 'var(--success)' :
                            checkinResponseRate >= 50 ? 'var(--warning)' : 'var(--error)',
                width: `${checkinResponseRate}%`,
                transition: 'width 0.5s ease',
              }}
            />
          </div>
        </div>
      )}

      {(inactivityStatus === 'concerning' || inactivityStatus === 'alert') && (
        <div style={{
          marginTop: '1rem',
          padding: '0.75rem',
          background: inactivityStatus === 'alert' ? '#ffebee' : '#fff8e1',
          border: `1px solid ${inactivityStatus === 'alert' ? '#ef9a9a' : '#ffe082'}`,
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}>
          <span>{inactivityStatus === 'alert' ? '🚨' : '⚠️'}</span>
          <span style={{ fontSize: '0.875rem', color: inactivityStatus === 'alert' ? '#c62828' : '#f57f17' }}>
            {inactivityStatus === 'alert'
              ? `No activity for over ${thresholds.alertMinutes >= 60 ? `${Math.floor(thresholds.alertMinutes / 60)} hour${Math.floor(thresholds.alertMinutes / 60) !== 1 ? 's' : ''}` : `${thresholds.alertMinutes} minutes`}. Consider checking in.`
              : `No activity for over ${thresholds.concerningMinutes >= 60 ? `${Math.floor(thresholds.concerningMinutes / 60)} hour${Math.floor(thresholds.concerningMinutes / 60) !== 1 ? 's' : ''}` : `${thresholds.concerningMinutes} minutes`}. Extended period of inactivity detected.`}
          </span>
        </div>
      )}
    </div>
  );
};

export default ActivityMonitor;
