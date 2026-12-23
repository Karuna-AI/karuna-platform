import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import type { CareCircle, DashboardData } from '../types';
import SetupWizard from '../components/SetupWizard';

interface CircleSummary {
  circleId: string;
  data: DashboardData | null;
  loading: boolean;
}

function CircleCard({ circle, summary }: { circle: CareCircle; summary: CircleSummary }) {
  const d = summary.data;
  const adherenceRate = d?.adherence.today.rate ?? null;
  const inactivityStatus = d?.activity.inactivityStatus ?? null;
  const alertCount = d?.alerts.count ?? 0;
  const inactivityMinutes = d?.activity.inactivityMinutes ?? null;

  const activityLabel = () => {
    if (inactivityMinutes === null) return null;
    if (inactivityMinutes < 60) return `Active ${inactivityMinutes}m ago`;
    if (inactivityMinutes < 1440) return `Active ${Math.floor(inactivityMinutes / 60)}h ago`;
    return `No activity ${Math.floor(inactivityMinutes / 1440)}d ago`;
  };

  return (
    <Link to={`/circles/${circle.id}`} style={{ textDecoration: 'none' }}>
      <div className="card" style={{ transition: 'transform 0.15s, box-shadow 0.15s', cursor: 'pointer' }}>
        {/* Header row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
          <div>
            <h3 style={{ marginBottom: '0.25rem', color: 'var(--text-primary)' }}>{circle.name}</h3>
            <p className="text-muted" style={{ fontSize: '0.875rem' }}>Caring for {circle.elderlyName}</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
            {circle.consentStatus && (
              <span style={{
                fontSize: '0.7rem', padding: '2px 8px', borderRadius: '999px', fontWeight: 500,
                background: circle.consentStatus === 'granted' ? '#e8f5e9' : circle.consentStatus === 'declined' ? '#ffebee' : '#fff8e1',
                color: circle.consentStatus === 'granted' ? 'var(--success)' : circle.consentStatus === 'declined' ? 'var(--error)' : 'var(--warning)',
              }}>
                {circle.consentStatus === 'granted' ? '✓ Active' : circle.consentStatus === 'declined' ? 'Declined' : 'Awaiting consent'}
              </span>
            )}
            {alertCount > 0 && (
              <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '999px', fontWeight: 600, background: '#ffebee', color: 'var(--error)' }}>
                🔔 {alertCount} alert{alertCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Live stats strip */}
        {summary.loading ? (
          <div style={{ height: '44px', background: 'var(--bg-secondary)', borderRadius: '8px', animation: 'pulse 1.5s ease-in-out infinite', marginBottom: '0.75rem' }} />
        ) : d ? (
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
            {/* Activity status */}
            <div style={{ flex: '1 1 auto', background: 'var(--bg-secondary)', borderRadius: '8px', padding: '0.5rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ fontSize: '0.9rem' }}>
                {inactivityStatus === 'active' ? '🟢' : inactivityStatus === 'normal' ? '🔵' : inactivityStatus === 'concerning' ? '🟡' : inactivityStatus === 'alert' ? '🔴' : '⚪'}
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{activityLabel() ?? 'No data'}</span>
            </div>
            {/* Adherence */}
            {adherenceRate !== null && (
              <div style={{ flex: '0 0 auto', background: 'var(--bg-secondary)', borderRadius: '8px', padding: '0.5rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.9rem' }}>💊</span>
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: adherenceRate >= 90 ? 'var(--success)' : adherenceRate >= 70 ? 'var(--warning)' : 'var(--error)' }}>
                  {adherenceRate}%
                </span>
              </div>
            )}
            {/* Check-in rate */}
            {d.checkins.total > 0 && (
              <div style={{ flex: '0 0 auto', background: 'var(--bg-secondary)', borderRadius: '8px', padding: '0.5rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.9rem' }}>📱</span>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{d.checkins.responseRate}% responding</span>
              </div>
            )}
          </div>
        ) : null}

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {circle.whatsappNumber ? (
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              💬 {circle.whatsappNumber}{circle.preferredLanguage ? ` · ${circle.preferredLanguage}` : ''}
            </span>
          ) : (
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Created {new Date(circle.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          )}
          <span style={{ color: 'var(--primary)', fontWeight: 500, fontSize: '0.875rem' }}>View →</span>
        </div>
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const { user, emailVerified } = useAuth();
  const [circles, setCircles] = useState<CareCircle[]>([]);
  const [summaries, setSummaries] = useState<Record<string, CircleSummary>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const loadSummary = useCallback(async (circleId: string) => {
    setSummaries(prev => ({ ...prev, [circleId]: { circleId, data: prev[circleId]?.data ?? null, loading: true } }));
    const res = await api.getDashboard(circleId);
    setSummaries(prev => ({
      ...prev,
      [circleId]: { circleId, data: res.success && res.data ? res.data : null, loading: false },
    }));
  }, []);

  const loadCircles = useCallback(async () => {
    const result = await api.getCareCircles();
    if (result.success && result.data) {
      setCircles(result.data);
      result.data.forEach(c => loadSummary(c.id));
    }
    setIsLoading(false);
  }, [loadSummary]);

  useEffect(() => {
    loadCircles();
    if (searchParams.get('setup') === '1') {
      setShowWizard(true);
      setSearchParams({}, { replace: true });
    }
  }, []);

  const handleWizardComplete = (circle: CareCircle) => {
    setCircles(prev => [...prev, circle]);
    loadSummary(circle.id);
    setShowWizard(false);
  };

  const handleResendVerification = async () => {
    const result = await api.resendVerificationEmail();
    if (result.success) setVerificationSent(true);
  };

  if (isLoading) {
    return <div className="loading"><div className="spinner" /></div>;
  }

  const totalAlerts = Object.values(summaries).reduce((n, s) => n + (s.data?.alerts.count ?? 0), 0);

  return (
    <div className="container" style={{ padding: '2rem 1rem' }}>
      {!emailVerified && (
        <div className="alert alert-warning" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Please verify your email address to unlock all features.</span>
          {verificationSent ? (
            <span style={{ fontWeight: 500, color: 'var(--success)' }}>Email sent!</span>
          ) : (
            <button className="btn btn-sm btn-secondary" onClick={handleResendVerification}>Resend email</button>
          )}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ marginBottom: '0.25rem' }}>
            Welcome, {user?.name}
            {totalAlerts > 0 && (
              <span style={{ marginLeft: '0.75rem', fontSize: '1rem', fontWeight: 600, background: 'var(--error)', color: '#fff', padding: '2px 10px', borderRadius: '999px', verticalAlign: 'middle' }}>
                {totalAlerts} alert{totalAlerts > 1 ? 's' : ''}
              </span>
            )}
          </h1>
          <p className="text-muted">Your care circles</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowWizard(true)}>
          + New Care Circle
        </button>
      </div>

      {circles.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">💬</div>
            <h3 className="empty-state-title">No Care Circles Yet</h3>
            <p className="text-muted" style={{ marginBottom: '0.5rem' }}>
              Set up a care circle to start sending medicine reminders and check-ins via WhatsApp.
            </p>
            <p className="text-muted" style={{ marginBottom: '1.5rem', fontSize: '0.875rem' }}>
              Takes about 2 minutes. Your parent confirms on WhatsApp and you're ready.
            </p>
            <button className="btn btn-primary" onClick={() => setShowWizard(true)}>
              Set up your first care circle
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-2">
          {circles.map(circle => (
            <CircleCard
              key={circle.id}
              circle={circle}
              summary={summaries[circle.id] ?? { circleId: circle.id, data: null, loading: true }}
            />
          ))}
        </div>
      )}

      {showWizard && (
        <SetupWizard
          onComplete={handleWizardComplete}
          onCancel={() => setShowWizard(false)}
        />
      )}
    </div>
  );
}
