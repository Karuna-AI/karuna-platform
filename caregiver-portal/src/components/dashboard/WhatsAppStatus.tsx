import React from 'react';
import type { CareCircle } from '../../types';

interface WhatsAppStatusProps {
  circle: CareCircle;
  isConnected: boolean;
  onSetup?: () => void;
}

export const WhatsAppStatus: React.FC<WhatsAppStatusProps> = ({ circle, isConnected, onSetup }) => {
  const hasWhatsApp = Boolean(circle.whatsappNumber);
  const consent = circle.consentStatus;

  const getConsentBadge = () => {
    if (!hasWhatsApp) return { label: 'Setup needed', color: 'var(--text-muted)', bg: 'var(--bg-tertiary)' };
    if (consent === 'granted') return { label: 'Consent granted ✓', color: 'var(--success)', bg: '#e8f5e9' };
    if (consent === 'declined') return { label: 'Consent declined', color: 'var(--error)', bg: '#ffebee' };
    return { label: 'Awaiting consent', color: 'var(--warning)', bg: '#fff8e1' };
  };

  const badge = getConsentBadge();

  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
      <div style={{
        width: '48px',
        height: '48px',
        borderRadius: '50%',
        background: hasWhatsApp && consent === 'granted' ? '#dcfce7' : 'var(--bg-tertiary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '1.5rem',
        flexShrink: 0,
      }}>
        💬
      </div>

      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
            Karuna WhatsApp
          </span>
          <span style={{
            fontSize: '0.75rem',
            padding: '2px 8px',
            borderRadius: '999px',
            background: badge.bg,
            color: badge.color,
            fontWeight: 500,
          }}>
            {badge.label}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <span style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: isConnected ? 'var(--success)' : '#a0aec0',
              display: 'inline-block',
            }} />
            {isConnected ? 'Live' : 'Polling'}
          </span>
        </div>

        {hasWhatsApp ? (
          <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            {circle.elderlyName} · {circle.whatsappNumber}
            {circle.preferredLanguage && (
              <span style={{ marginLeft: '0.5rem', color: 'var(--text-muted)' }}>
                · {circle.preferredLanguage}
              </span>
            )}
          </div>
        ) : (
          <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Add a WhatsApp number to start sending medicine reminders
          </div>
        )}
      </div>

      {!hasWhatsApp && onSetup && (
        <button className="btn btn-sm btn-primary" onClick={onSetup} style={{ flexShrink: 0 }}>
          Set up
        </button>
      )}

      {hasWhatsApp && consent !== 'granted' && onSetup && (
        <button className="btn btn-sm btn-secondary" onClick={onSetup} style={{ flexShrink: 0 }}>
          Resend consent
        </button>
      )}
    </div>
  );
};

export default WhatsAppStatus;
