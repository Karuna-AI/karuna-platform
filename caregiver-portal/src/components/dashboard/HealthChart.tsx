import React, { useEffect, useState, useCallback } from 'react';
import api from '../../services/api';
import type { HealthReading } from '../../types';

interface HealthChartProps {
  circleId: string;
}

type MetricKey = 'blood_pressure' | 'heart_rate' | 'blood_glucose' | 'oxygen_saturation' | 'weight' | 'steps';

const METRIC_CONFIG: Record<MetricKey, { label: string; icon: string; unit: string; color: string; extract: (r: HealthReading) => number | null }> = {
  blood_pressure: { label: 'Blood Pressure (systolic)', icon: '🩸', unit: 'mmHg', color: '#e53e3e', extract: (r) => (r.value as any)?.systolic ?? null },
  heart_rate:     { label: 'Heart Rate', icon: '❤️', unit: 'bpm',   color: '#d53f8c', extract: (r) => (r.value as any)?.value ?? (r.value as any)?.bpm ?? null },
  blood_glucose:  { label: 'Blood Glucose', icon: '🍬', unit: 'mg/dL', color: '#d69e2e', extract: (r) => (r.value as any)?.value ?? null },
  oxygen_saturation: { label: 'SpO2', icon: '💨', unit: '%', color: '#3182ce', extract: (r) => (r.value as any)?.value ?? null },
  weight:         { label: 'Weight', icon: '⚖️', unit: 'kg', color: '#38a169', extract: (r) => (r.value as any)?.value ?? null },
  steps:          { label: 'Steps', icon: '🚶', unit: 'steps', color: '#805ad5', extract: (r) => (r.value as any)?.value ?? (r.value as any)?.count ?? null },
};


export const HealthChart: React.FC<HealthChartProps> = ({ circleId }) => {
  const [data, setData] = useState<Record<string, HealthReading[]>>({});
  const [loading, setLoading] = useState(true);
  const [activeMetric, setActiveMetric] = useState<MetricKey>('blood_pressure');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await api.getHealthData(circleId, 14);
    if (res.success && res.data) setData(res.data.data);
    setLoading(false);
  }, [circleId]);

  useEffect(() => { load(); }, [load]);

  const availableMetrics = (Object.keys(METRIC_CONFIG) as MetricKey[]).filter(k => (data[k]?.length ?? 0) > 0);

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h3 className="card-title">📈 Health Trends (14 days)</h3>
        {!loading && availableMetrics.length === 0 && (
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>No data yet</span>
        )}
      </div>

      {loading ? (
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ height: '80px', flex: '1 1 140px', background: 'var(--bg-secondary)', borderRadius: '8px', animation: 'pulse 1.5s ease-in-out infinite' }} />
          ))}
        </div>
      ) : availableMetrics.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
          <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '0.5rem' }}>📊</span>
          <p style={{ fontWeight: 500 }}>No health data recorded yet</p>
          <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>Data appears here when synced from the mobile app</p>
        </div>
      ) : (
        <>
          {/* Metric selector pills */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {availableMetrics.map(key => (
              <button
                key={key}
                onClick={() => setActiveMetric(key)}
                style={{
                  padding: '4px 12px',
                  borderRadius: '20px',
                  border: `1px solid ${activeMetric === key ? METRIC_CONFIG[key].color : 'var(--border)'}`,
                  background: activeMetric === key ? METRIC_CONFIG[key].color + '18' : 'transparent',
                  color: activeMetric === key ? METRIC_CONFIG[key].color : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  fontWeight: activeMetric === key ? 600 : 400,
                }}
              >
                {METRIC_CONFIG[key].icon} {METRIC_CONFIG[key].label}
              </button>
            ))}
          </div>

          {/* Chart area */}
          {availableMetrics.includes(activeMetric) && (() => {
            const cfg = METRIC_CONFIG[activeMetric];
            const readings = [...(data[activeMetric] ?? [])].sort(
              (a, b) => new Date(a.measuredAt).getTime() - new Date(b.measuredAt).getTime()
            );
            const values = readings.map(r => cfg.extract(r)).filter((v): v is number => v !== null);
            const labels = readings.map(r => {
              const d = new Date(r.measuredAt);
              return `${d.getDate()}/${d.getMonth() + 1}`;
            });
            const latest = values[values.length - 1];
            const prev = values[values.length - 2];
            const delta = latest != null && prev != null ? latest - prev : null;

            return (
              <div>
                {/* Big number */}
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <span style={{ fontSize: '2.5rem', fontWeight: 700, color: cfg.color }}>
                    {latest?.toFixed(0) ?? '—'}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>{cfg.unit}</span>
                  {delta !== null && (
                    <span style={{ fontSize: '0.875rem', color: delta > 0 ? 'var(--error)' : 'var(--success)', marginLeft: '0.25rem' }}>
                      {delta > 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}
                    </span>
                  )}
                </div>

                {/* SVG bar chart */}
                <BarChart values={values} labels={labels} color={cfg.color} unit={cfg.unit} />
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
};

function BarChart({ values, labels, color, unit }: { values: number[]; labels: string[]; color: string; unit: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  if (values.length === 0) return null;

  const W = 100, H = 80;
  const max = Math.max(...values) * 1.1;
  const barW = Math.max(2, (W / values.length) - 2);

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${Math.max(W, values.length * (barW + 2))} ${H + 20}`}
        style={{ width: '100%', maxWidth: '100%', display: 'block' }}
        preserveAspectRatio="none"
      >
        {values.map((v, i) => {
          const barH = (v / max) * H;
          const x = i * (barW + 2);
          const y = H - barH;
          const isHov = hovered === i;
          return (
            <g key={i}>
              <rect
                x={x} y={y} width={barW} height={barH}
                rx="2"
                fill={isHov ? color : color + '99'}
                style={{ cursor: 'pointer', transition: 'fill 0.1s' }}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              />
              {isHov && (
                <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="6" fill={color} fontWeight="bold">
                  {v.toFixed(0)}{unit === 'steps' ? '' : ''}
                </text>
              )}
              {(i === 0 || i === values.length - 1 || i % Math.ceil(values.length / 5) === 0) && (
                <text x={x + barW / 2} y={H + 14} textAnchor="middle" fontSize="5.5" fill="#999">
                  {labels[i]}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default HealthChart;
