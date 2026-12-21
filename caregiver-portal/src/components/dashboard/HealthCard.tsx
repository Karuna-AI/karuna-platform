import React from 'react';
import type { HealthReading } from '../../types';

interface HealthCardProps {
  readings: HealthReading[];
}

const healthTypeConfig: Record<string, { icon: string; label: string; unit: string; format: (v: Record<string, number>) => string }> = {
  heart_rate: { icon: '❤️', label: 'Heart Rate', unit: 'bpm', format: (v) => `${v.value || v.bpm || '-'}` },
  blood_pressure: { icon: '🩸', label: 'Blood Pressure', unit: 'mmHg', format: (v) => `${v.systolic || '-'}/${v.diastolic || '-'}` },
  steps: { icon: '🚶', label: 'Steps Today', unit: 'steps', format: (v) => `${(v.value || v.count || 0).toLocaleString()}` },
  weight: { icon: '⚖️', label: 'Weight', unit: 'kg', format: (v) => `${v.value || '-'}` },
  blood_glucose: { icon: '🍬', label: 'Blood Glucose', unit: 'mg/dL', format: (v) => `${v.value || '-'}` },
  oxygen_saturation: { icon: '💨', label: 'Oxygen Saturation', unit: '%', format: (v) => `${v.value || '-'}` },
  temperature: { icon: '🌡️', label: 'Temperature', unit: '°F', format: (v) => `${v.value || '-'}` },
  sleep: { icon: '😴', label: 'Sleep Duration', unit: 'hrs', format: (v) => `${((v.duration || v.value || 0) / 60).toFixed(1)}` },
};

const getTimeAgo = (dateStr: string): string => {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return 'Unknown';
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) return 'Just now';
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
};

export const HealthCard: React.FC<HealthCardProps> = ({ readings }) => {
  if (readings.length === 0) {
    return (
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: '1rem' }}>Health Vitals</h3>
        <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
          <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '0.5rem' }}>📊</span>
          <p>No health data available</p>
          <p style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>Data will appear when synced from device</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <h3 className="card-title" style={{ marginBottom: '1rem' }}>Health Vitals</h3>
      <div className="grid grid-2" style={{ gap: '0.75rem' }}>
        {readings.map((reading) => {
          const config = healthTypeConfig[reading.dataType] || {
            icon: '📊',
            label: reading.dataType.replace(/_/g, ' '),
            unit: reading.unit || '',
            format: (v: Record<string, number>) => JSON.stringify(v),
          };
          const value: Record<string, number> =
            reading.value !== null && typeof reading.value === 'object'
              ? (reading.value as Record<string, number>)
              : { value: (reading.value as number) ?? 0 };

          return (
            <div
              key={reading.id}
              style={{
                background: 'var(--bg-secondary)',
                borderRadius: '8px',
                padding: '0.875rem',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '1.5rem' }}>{config.icon}</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{config.label}</span>
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {config.format(value)}
                <span style={{ fontSize: '0.875rem', fontWeight: 400, color: 'var(--text-muted)', marginLeft: '0.25rem' }}>
                  {config.unit}
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                {getTimeAgo(reading.measuredAt)}
                {reading.source && reading.source !== 'device' && (
                  <span style={{ marginLeft: '0.25rem' }}>• {reading.source}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default HealthCard;
