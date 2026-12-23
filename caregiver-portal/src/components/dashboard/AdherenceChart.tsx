import React, { useEffect, useState, useCallback } from 'react';
import api from '../../services/api';

interface AdherenceChartProps {
  circleId: string;
}

interface DailyAdherence {
  date: string;
  taken: number;
  missed: number;
  skipped: number;
  rate: number;
}

export const AdherenceChart: React.FC<AdherenceChartProps> = ({ circleId }) => {
  const [days, setDays] = useState<DailyAdherence[]>([]);
  const [loading, setLoading] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api.getAdherence(circleId, 14);
    if (res.success && res.data) {
      // Build per-day buckets from recentDoses
      const buckets: Record<string, DailyAdherence> = {};
      const all = [...(res.data.recentDoses ?? []), ...(res.data.todaysDoses ?? [])];
      all.forEach(dose => {
        const dateKey = dose.scheduledTime.slice(0, 10);
        if (!buckets[dateKey]) buckets[dateKey] = { date: dateKey, taken: 0, missed: 0, skipped: 0, rate: 0 };
        if (dose.status === 'taken') buckets[dateKey].taken++;
        else if (dose.status === 'missed') buckets[dateKey].missed++;
        else if (dose.status === 'skipped') buckets[dateKey].skipped++;
      });
      // Compute rate per day
      Object.values(buckets).forEach(d => {
        const total = d.taken + d.missed + d.skipped;
        d.rate = total > 0 ? Math.round((d.taken / total) * 100) : 0;
      });
      const sorted = Object.values(buckets).sort((a, b) => a.date.localeCompare(b.date));
      setDays(sorted);
    }
    setLoading(false);
  }, [circleId]);

  useEffect(() => { load(); }, [load]);

  const getColor = (rate: number) =>
    rate >= 90 ? 'var(--success)' : rate >= 70 ? 'var(--warning)' : 'var(--error)';

  const avg = days.length > 0 ? Math.round(days.reduce((s, d) => s + d.rate, 0) / days.length) : null;
  const trend = days.length >= 3
    ? days.slice(-3).reduce((s, d) => s + d.rate, 0) / 3 - days.slice(0, 3).reduce((s, d) => s + d.rate, 0) / 3
    : null;

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h3 className="card-title">💊 Adherence History (14 days)</h3>
        {avg !== null && (
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '1.5rem', fontWeight: 700, color: getColor(avg) }}>{avg}%</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '0.25rem' }}>avg</span>
            {trend !== null && (
              <span style={{ fontSize: '0.75rem', marginLeft: '0.5rem', color: trend > 0 ? 'var(--success)' : trend < -5 ? 'var(--error)' : 'var(--text-muted)' }}>
                {trend > 0 ? '↗ Improving' : trend < -5 ? '↘ Declining' : '→ Stable'}
              </span>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div style={{ height: '100px', background: 'var(--bg-secondary)', borderRadius: '8px', animation: 'pulse 1.5s ease-in-out infinite' }} />
      ) : days.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
          <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '0.5rem' }}>💊</span>
          <p style={{ fontWeight: 500 }}>No medication logs yet</p>
          <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>Logs appear after medications are added and taken</p>
        </div>
      ) : (
        <>
          {/* Bar chart */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '80px', marginBottom: '0.5rem' }}>
            {days.map((d, i) => (
              <div
                key={d.date}
                style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', cursor: 'pointer', position: 'relative' }}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              >
                {hovered === i && (
                  <div style={{
                    position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)',
                    background: 'var(--text-primary)', color: '#fff', padding: '4px 8px',
                    borderRadius: '6px', fontSize: '0.7rem', whiteSpace: 'nowrap', zIndex: 10, marginBottom: '4px',
                  }}>
                    {new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    <br />{d.taken}✓ {d.missed}✗ — {d.rate}%
                  </div>
                )}
                <div
                  style={{
                    width: '100%',
                    height: `${d.rate}%`,
                    background: hovered === i ? getColor(d.rate) : getColor(d.rate) + 'CC',
                    borderRadius: '3px 3px 0 0',
                    minHeight: '3px',
                    transition: 'background 0.1s',
                    alignSelf: 'flex-end',
                  }}
                />
              </div>
            ))}
          </div>

          {/* X-axis labels */}
          <div style={{ display: 'flex', gap: '4px' }}>
            {days.map((d, i) => (
              <div key={d.date} style={{ flex: 1, textAlign: 'center', fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                {(i === 0 || i === days.length - 1 || i % 3 === 0)
                  ? new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
                  : ''}
              </div>
            ))}
          </div>

          {/* Legend */}
          <div style={{ display: 'flex', gap: '1rem', marginTop: '0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--success)' }}>● ≥90% Excellent</span>
            <span style={{ color: 'var(--warning)' }}>● 70–89% Good</span>
            <span style={{ color: 'var(--error)' }}>● &lt;70% Needs attention</span>
          </div>
        </>
      )}
    </div>
  );
};

export default AdherenceChart;
