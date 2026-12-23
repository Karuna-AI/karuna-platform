import React, { useEffect, useState, useCallback } from 'react';
import api from '../../services/api';
import type { CheckinLog } from '../../types';

interface ConversationFeedProps {
  circleId: string;
  patientName: string;
}

const RESPONSE_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  positive:    { label: 'Responded ✓', color: '#276749', bg: '#c6f6d5' },
  negative:    { label: 'Declined',    color: '#9b2c2c', bg: '#fed7d7' },
  dismissed:   { label: 'Dismissed',  color: '#744210', bg: '#fefcbf' },
  no_response: { label: 'No reply',   color: '#4a5568', bg: '#e2e8f0' },
};

const CHECKIN_TYPE_LABEL: Record<string, string> = {
  wellness:            'Wellness check-in',
  medication_reminder: 'Medication reminder',
  activity_nudge:      'Activity nudge',
  hydration:           'Hydration reminder',
  rest:                'Rest reminder',
};

function timeAgo(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export const ConversationFeed: React.FC<ConversationFeedProps> = ({ circleId, patientName }) => {
  const [checkins, setCheckins] = useState<CheckinLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(7);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    const res = await api.getCheckins(circleId, d);
    if (res.success && res.data) setCheckins(res.data.checkins);
    setLoading(false);
  }, [circleId]);

  useEffect(() => { load(days); }, [load, days]);

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h3 className="card-title">💬 WhatsApp Activity</h3>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <select
            className="form-input"
            value={days}
            onChange={e => setDays(Number(e.target.value))}
            style={{ padding: '2px 8px', fontSize: '0.8rem', width: 'auto' }}
          >
            <option value={3}>Last 3 days</option>
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ height: '64px', background: 'var(--bg-secondary)', borderRadius: '8px', animation: 'pulse 1.5s ease-in-out infinite' }} />
          ))}
        </div>
      ) : checkins.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
          <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '0.5rem' }}>💬</span>
          <p style={{ fontWeight: 500 }}>No messages in this period</p>
          <p style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
            Messages appear here once Karuna starts sending check-ins to {patientName}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
          {checkins.map((c, idx) => {
            const resp = c.response ? (RESPONSE_CONFIG[c.response] ?? RESPONSE_CONFIG.no_response) : RESPONSE_CONFIG.no_response;
            const isLast = idx === checkins.length - 1;
            return (
              <div key={c.id} style={{ position: 'relative', paddingLeft: '2rem', paddingBottom: isLast ? 0 : '1.25rem' }}>
                {/* Timeline line */}
                {!isLast && (
                  <div style={{
                    position: 'absolute', left: '7px', top: '20px', bottom: 0,
                    width: '2px', background: 'var(--border)',
                  }} />
                )}
                {/* Dot */}
                <div style={{
                  position: 'absolute', left: 0, top: '8px',
                  width: '16px', height: '16px', borderRadius: '50%',
                  background: c.response === 'positive' ? 'var(--success)' : c.response === 'negative' ? 'var(--error)' : 'var(--border)',
                  border: '2px solid white',
                  boxShadow: '0 0 0 1px var(--border)',
                }} />

                {/* Message bubble */}
                <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '0.75rem', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      {CHECKIN_TYPE_LABEL[c.checkinType] ?? c.checkinType.replace(/_/g, ' ')}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', flexShrink: 0, marginLeft: '0.5rem' }}>
                      {timeAgo(c.createdAt)}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.875rem', color: 'var(--text-primary)', margin: 0, lineHeight: 1.5 }}>
                    {c.message}
                  </p>
                  {c.responseText && (
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.4rem', fontStyle: 'italic' }}>
                      "{c.responseText}"
                    </p>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <span style={{
                      display: 'inline-block', fontSize: '0.7rem', padding: '1px 8px', borderRadius: '20px',
                      background: resp.bg, color: resp.color, fontWeight: 500,
                    }}>
                      {patientName}: {resp.label}
                    </span>
                    {c.respondedAt && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        replied {timeAgo(c.respondedAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ConversationFeed;
