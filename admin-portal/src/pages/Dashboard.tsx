import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import type { DashboardMetricsPayload } from '../types';

const REFRESH_INTERVAL_MS = 30_000;

interface DailyPoint { date: string; count: string | number }

function Sparkline({ data, color = 'var(--primary)', height = 56 }: { data: DailyPoint[]; color?: string; height?: number }) {
  if (!data || data.length < 2) {
    return <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.75rem' }}>No data yet</div>;
  }
  const values = data.map(d => Number(d.count));
  const max = Math.max(...values, 1);
  const w = 300;
  const pad = 4;
  const usableW = w - pad * 2;
  const usableH = height - pad * 2;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * usableW;
    const y = pad + (1 - v / max) * usableH;
    return `${x},${y}`;
  });
  const lineD = `M ${pts.join(' L ')}`;
  const fillD = `${lineD} L ${pad + usableW},${pad + usableH} L ${pad},${pad + usableH} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} style={{ width: '100%', height }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`sg-${color.replace(/[^a-z]/gi, '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={fillD} fill={`url(#sg-${color.replace(/[^a-z]/gi, '')})`} />
      <path d={lineD} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1].split(',')[0]} cy={pts[pts.length - 1].split(',')[1]} r="3.5" fill={color} />
    </svg>
  );
}

function TrendCard({ title, total, change, data, color }: { title: string; total: number; change: string; data: DailyPoint[]; color?: string }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{title}</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, lineHeight: 1.2, marginTop: '2px', color: 'var(--text)' }}>{total.toLocaleString()}</div>
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--success)', fontWeight: 600, background: 'rgba(34,197,94,0.08)', padding: '2px 8px', borderRadius: '99px', marginTop: '2px' }}>{change}</div>
      </div>
      <Sparkline data={data} color={color} height={56} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
        <span>{data[0]?.date ? new Date(data[0].date).toLocaleDateString('en', { month: 'short', day: 'numeric' }) : ''}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [metrics, setMetrics] = useState<DashboardMetricsPayload | null>(null);
  const [detailed, setDetailed] = useState<{ signups: DailyPoint[]; dailyActiveUsers: DailyPoint[] } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(30);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadMetrics = async () => {
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();
    setError(null);
    const [summaryResult, detailedResult] = await Promise.all([
      api.getDashboardMetrics(),
      api.getDetailedMetrics(30),
    ]);
    if (abortRef.current?.signal.aborted) return;
    if (summaryResult.success) {
      setMetrics(summaryResult.data);
    } else {
      setError(summaryResult.error || 'Failed to load metrics');
    }
    if (detailedResult.success) {
      const d = detailedResult.data as { signups?: DailyPoint[]; dailyActiveUsers?: DailyPoint[] };
      setDetailed({ signups: d.signups || [], dailyActiveUsers: d.dailyActiveUsers || [] });
    }
    setIsLoading(false);
  };

  const startRefreshCycle = () => {
    setSecondsUntilRefresh(30);
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = setInterval(() => {
      setSecondsUntilRefresh((s) => (s <= 1 ? 30 : s - 1));
    }, 1000);
  };

  const handleRefresh = () => {
    loadMetrics();
    startRefreshCycle();
  };

  useEffect(() => {
    loadMetrics();
    startRefreshCycle();
    intervalRef.current = setInterval(handleRefresh, REFRESH_INTERVAL_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  if (isLoading) {
    return <div className="loading"><div className="spinner" /></div>;
  }

  const totalSignups = detailed?.signups.reduce((s, d) => s + Number(d.count), 0) ?? 0;
  const totalDAU = detailed?.dailyActiveUsers.reduce((s, d) => s + Number(d.count), 0) ?? 0;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Refreshes in {secondsUntilRefresh}s
          </span>
          <button onClick={handleRefresh} className="btn btn-secondary">
            Refresh Now
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: '1.5rem' }}>
          {error} — <button className="btn-link" onClick={handleRefresh}>Retry</button>
        </div>
      )}

      {metrics && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Total Users</div>
              <div className="stat-value">{metrics?.users?.total || 0}</div>
              <div className="stat-change positive">
                +{metrics?.users?.new_last_month || 0} this month
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Active Users</div>
              <div className="stat-value">{metrics?.users?.active || 0}</div>
              <div className="stat-change">
                {metrics?.users?.active_last_week || 0} active this week
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Care Circles</div>
              <div className="stat-value">{metrics?.circles?.total || 0}</div>
              <div className="stat-change">
                ~{Math.round(metrics?.circles?.avg_members || 0)} avg members
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Active Alerts</div>
              <div className="stat-value" style={{ color: metrics?.alerts?.active > 0 ? 'var(--warning)' : 'var(--success)' }}>
                {metrics?.alerts?.active || 0}
              </div>
              <div className="stat-change" style={{ color: 'var(--error)' }}>
                {metrics?.alerts?.critical || 0} critical
              </div>
            </div>
          </div>

          {/* Growth trend charts */}
          {detailed && (detailed.signups.length > 0 || detailed.dailyActiveUsers.length > 0) && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
              <TrendCard
                title="New users (30d)"
                total={totalSignups}
                change={`+${metrics?.users?.new_last_month || 0} this month`}
                data={detailed.signups}
                color="var(--primary)"
              />
              <TrendCard
                title="Daily active circles (30d)"
                total={totalDAU}
                change={`${metrics?.activity?.active_circles || 0} active today`}
                data={detailed.dailyActiveUsers}
                color="#22c55e"
              />
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Activity Overview</h3>
              </div>
              <div className="detail-grid">
                <div className="detail-item">
                  <div className="detail-label">Activities (24h)</div>
                  <div className="detail-value">{metrics?.activity?.total_activities || 0}</div>
                </div>
                <div className="detail-item">
                  <div className="detail-label">Active Circles (24h)</div>
                  <div className="detail-value">{metrics?.activity?.active_circles || 0}</div>
                </div>
              </div>
            </div>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Alert Summary</h3>
              </div>
              <div className="detail-grid">
                <div className="detail-item">
                  <div className="detail-label">Critical</div>
                  <div className="detail-value" style={{ color: 'var(--error)' }}>{metrics?.alerts?.critical || 0}</div>
                </div>
                <div className="detail-item">
                  <div className="detail-label">High Priority</div>
                  <div className="detail-value" style={{ color: 'var(--warning)' }}>{metrics?.alerts?.high || 0}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="card" style={{ marginTop: '1.5rem' }}>
            <div className="card-header">
              <h3 className="card-title">Quick Actions</h3>
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <Link to="/users" className="btn btn-secondary">Manage Users</Link>
              <Link to="/circles" className="btn btn-secondary">View Circles</Link>
              <Link to="/feature-flags" className="btn btn-secondary">Feature Flags</Link>
              <Link to="/audit-logs" className="btn btn-secondary">Audit Logs</Link>
            </div>
          </div>

          {metrics?.timestamp && (
            <div style={{ textAlign: 'center', marginTop: '2rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              Last updated: {new Date(metrics.timestamp).toLocaleString()}
            </div>
          )}
        </>
      )}
    </div>
  );
}
