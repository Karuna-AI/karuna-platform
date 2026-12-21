import React from 'react';

interface AdherenceData {
  taken: number;
  missed: number;
  skipped: number;
  pending: number;
  rate: number;
}

interface AdherenceCardProps {
  data: AdherenceData;
  onViewDetails?: () => void;
}

export const AdherenceCard: React.FC<AdherenceCardProps> = ({ data, onViewDetails }) => {
  const getAdherenceColor = (rate: number): string => {
    if (rate >= 90) return 'var(--success)';
    if (rate >= 70) return 'var(--warning)';
    return 'var(--error)';
  };

  const getAdherenceStatus = (rate: number): string => {
    if (rate >= 90) return 'Excellent';
    if (rate >= 70) return 'Good';
    if (rate >= 50) return 'Needs Attention';
    return 'Critical';
  };

  const totalDoses = data.taken + data.missed + data.skipped + data.pending;

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h3 className="card-title">
          <span style={{ marginRight: '0.5rem' }}>💊</span>
          Medication Adherence
        </h3>
        {onViewDetails && (
          <button
            onClick={onViewDetails}
            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.875rem', cursor: 'pointer', padding: 0 }}
          >
            View Details →
          </button>
        )}
      </div>

      {totalDoses === 0 ? (
        <div style={{ textAlign: 'center', padding: '1rem 0', color: 'var(--text-muted)' }}>
          <p>No medications scheduled for today</p>
        </div>
      ) : (
        <>
          <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
            <div style={{ fontSize: '2.5rem', fontWeight: 700, color: getAdherenceColor(data.rate) }}>
              {data.rate}%
            </div>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              {getAdherenceStatus(data.rate)}
            </div>
          </div>

          {/* Progress bar */}
          <div style={{ background: 'var(--bg-tertiary)', borderRadius: '999px', height: '10px', marginBottom: '1rem' }}>
            <div
              style={{
                height: '10px',
                borderRadius: '999px',
                background: getAdherenceColor(data.rate),
                width: `${data.rate}%`,
                transition: 'width 0.5s ease',
              }}
            />
          </div>

          {/* Stats grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', textAlign: 'center' }}>
            {[
              { label: 'Taken', value: data.taken, bg: '#e8f5e9', color: 'var(--success)' },
              { label: 'Missed', value: data.missed, bg: '#ffebee', color: 'var(--error)' },
              { label: 'Skipped', value: data.skipped, bg: '#fff8e1', color: 'var(--warning)' },
              { label: 'Pending', value: data.pending, bg: 'var(--bg-tertiary)', color: 'var(--text-secondary)' },
            ].map(({ label, value, bg, color }) => (
              <div key={label} style={{ background: bg, borderRadius: '6px', padding: '0.5rem' }}>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color }}>{value}</div>
                <div style={{ fontSize: '0.75rem', color }}>{label}</div>
              </div>
            ))}
          </div>

          {data.missed > 0 && (
            <div style={{
              marginTop: '1rem',
              padding: '0.75rem',
              background: '#ffebee',
              border: '1px solid #ef9a9a',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}>
              <span>⚠️</span>
              <span style={{ fontSize: '0.875rem', color: '#c62828' }}>
                {data.missed} medication{data.missed > 1 ? 's' : ''} missed today
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdherenceCard;
