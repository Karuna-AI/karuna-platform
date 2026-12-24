interface WhatsAppTabProps {
  circleId: string;
  patientName: string;
  whatsappNumber?: string;
  consentStatus?: string;
}

const MODULES = [
  { icon: '💊', label: 'Medicine reminders', desc: 'Morning, afternoon, evening — with dose confirmation replies' },
  { icon: '🌅', label: 'Morning check-in', desc: 'Daily how-are-you message; flags missed replies for you' },
  { icon: '📅', label: 'Appointment reminders', desc: '24h and 2h reminders before every appointment in the vault' },
  { icon: '🔔', label: 'Caregiver alerts', desc: 'Notifies you when a dose is missed or check-in is unanswered' },
  { icon: '📊', label: 'Health log prompts', desc: 'Collects BP, blood sugar, weight readings and stores them' },
  { icon: '🆘', label: 'Emergency contact alerts', desc: 'Contacts your emergency list if no response after a threshold' },
];

export function AgentSetupTab({ patientName, whatsappNumber, consentStatus }: WhatsAppTabProps) {
  const isConnected = consentStatus === 'granted';
  const isPending = !consentStatus || consentStatus === 'pending';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '680px' }}>

      {/* Status card */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '12px',
            background: isConnected ? 'rgba(76,175,80,0.1)' : 'rgba(255,152,0,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '24px', flexShrink: 0,
          }}>💬</div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 600, margin: 0 }}>WhatsApp Connection</h2>
              <span style={{
                fontSize: '0.7rem', padding: '2px 8px', borderRadius: '999px', fontWeight: 600,
                background: isConnected ? '#e8f5e9' : '#fff8e1',
                color: isConnected ? 'var(--success)' : 'var(--warning)',
              }}>
                {isConnected ? '✓ Active' : isPending ? 'Pending confirmation' : 'Not connected'}
              </span>
            </div>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
              Karuna reaches {patientName} via WhatsApp. No app download needed on their side — they just reply to messages as usual.
            </p>
          </div>
        </div>

        {whatsappNumber && (
          <div style={{
            marginTop: '1rem', padding: '0.75rem 1rem',
            background: 'var(--bg-secondary)', borderRadius: '8px',
            display: 'flex', alignItems: 'center', gap: '0.75rem',
          }}>
            <span style={{ fontSize: '1.1rem' }}>📱</span>
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '1px' }}>Connected number</div>
              <div style={{ fontWeight: 600, fontFamily: 'monospace', letterSpacing: '0.03em' }}>{whatsappNumber}</div>
            </div>
          </div>
        )}

        {isPending && (
          <div style={{
            marginTop: '1rem', padding: '0.875rem 1rem',
            background: '#fff8e1', border: '1px solid #ffe0b2',
            borderRadius: '8px', fontSize: '0.85rem', color: '#795548', lineHeight: 1.55,
          }}>
            <strong>Waiting for {patientName} to confirm.</strong> Karuna will send a WhatsApp message to {whatsappNumber || 'the number on file'} asking them to confirm. Once they reply, messages will start flowing.
          </div>
        )}
      </div>

      {/* Modules */}
      <div className="card">
        <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.25rem' }}>What Karuna sends</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          These are the message types Karuna can send to {patientName}. Add the data for each in the Vault tab to activate them.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
          {MODULES.map((m, i) => (
            <div key={m.label} style={{
              display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
              padding: '0.75rem 0',
              borderBottom: i < MODULES.length - 1 ? '1px solid var(--border)' : 'none',
            }}>
              <span style={{ fontSize: '1.1rem', marginTop: '1px', flexShrink: 0 }}>{m.icon}</span>
              <div>
                <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>{m.label}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '1px' }}>{m.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Coming soon: AI agent */}
      <div style={{
        padding: '1rem 1.25rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border)',
        borderRadius: '10px',
        display: 'flex', gap: '0.75rem', alignItems: 'flex-start',
      }}>
        <span style={{ fontSize: '1.1rem', marginTop: '1px' }}>🤖</span>
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '3px' }}>
            AI agent actions <span style={{ fontWeight: 400, fontSize: '0.72rem', color: 'var(--primary)', marginLeft: '6px', background: 'rgba(74,144,164,0.1)', padding: '1px 7px', borderRadius: '99px' }}>Coming soon</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            When {patientName} asks to book a ride, refill a prescription, or order food on WhatsApp — Karuna's AI agent will handle it automatically. Configure AI agent actions here once they're available.
          </div>
        </div>
      </div>

    </div>
  );
}
