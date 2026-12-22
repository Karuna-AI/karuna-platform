import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import type { CareCircle } from '../types';
import SetupWizard from '../components/SetupWizard';

export default function Dashboard() {
  const { user, emailVerified } = useAuth();
  const [circles, setCircles] = useState<CareCircle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    loadCircles();
    // Auto-open wizard after fresh registration
    if (searchParams.get('setup') === '1') {
      setShowWizard(true);
      setSearchParams({}, { replace: true });
    }
  }, []);

  const loadCircles = async () => {
    const result = await api.getCareCircles();
    if (result.success && result.data) {
      setCircles(result.data);
    }
    setIsLoading(false);
  };

  const handleWizardComplete = (circle: CareCircle) => {
    setCircles((prev) => [...prev, circle]);
    setShowWizard(false);
  };

  const handleResendVerification = async () => {
    const result = await api.resendVerificationEmail();
    if (result.success) setVerificationSent(true);
  };

  if (isLoading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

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
          <h1 style={{ marginBottom: '0.25rem' }}>Welcome, {user?.name}</h1>
          <p className="text-muted">Your care circles</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => setShowWizard(true)}
        >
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
            <button
              className="btn btn-primary"
              onClick={() => setShowWizard(true)}
            >
              Set up your first care circle
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-2">
          {circles.map((circle) => (
            <Link
              key={circle.id}
              to={`/circles/${circle.id}`}
              style={{ textDecoration: 'none' }}
            >
              <div className="card" style={{ transition: 'transform 0.2s, box-shadow 0.2s' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ marginBottom: '0.25rem', color: 'var(--text-primary)' }}>
                      {circle.name}
                    </h3>
                    <p className="text-muted" style={{ fontSize: '0.875rem' }}>
                      Caring for {circle.elderlyName}
                    </p>
                  </div>
                  {/* Consent status badge */}
                  {circle.consentStatus && (
                    <span style={{
                      fontSize: '0.7rem',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontWeight: 500,
                      background: circle.consentStatus === 'granted' ? '#e8f5e9' :
                                  circle.consentStatus === 'declined' ? '#ffebee' : '#fff8e1',
                      color: circle.consentStatus === 'granted' ? 'var(--success)' :
                             circle.consentStatus === 'declined' ? 'var(--error)' : 'var(--warning)',
                    }}>
                      {circle.consentStatus === 'granted' ? '✓ Active' :
                       circle.consentStatus === 'declined' ? 'Declined' : 'Awaiting consent'}
                    </span>
                  )}
                </div>

                {circle.whatsappNumber && (
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                    💬 {circle.whatsappNumber}
                    {circle.preferredLanguage && ` · ${circle.preferredLanguage}`}
                  </p>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                    Created {new Date(circle.createdAt).toLocaleDateString()}
                  </span>
                  <span style={{ color: 'var(--primary)', fontWeight: 500, fontSize: '0.875rem' }}>
                    View →
                  </span>
                </div>
              </div>
            </Link>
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
