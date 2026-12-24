import { useState } from 'react';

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

const AGENTS = [
  {
    id: 'muse',
    name: 'Muse',
    provider: 'Meta AI',
    icon: '🔮',
    description: 'Muse is Meta\'s conversational AI. Connect it to let your parent chat with an AI companion on WhatsApp — it can answer questions, tell stories, and have natural conversations.',
    fields: [{ key: 'apiKey', label: 'Meta AI API key', placeholder: 'meta-muse-…', type: 'password' as const }],
  },
  {
    id: 'webhook',
    name: 'Custom Webhook',
    provider: 'n8n / Zapier / Make',
    icon: '🔗',
    description: 'Route WhatsApp messages to your own automation workflow. Use n8n, Zapier, Make or any service that accepts an HTTP POST.',
    fields: [
      { key: 'webhookUrl', label: 'Webhook URL', placeholder: 'https://n8n.yourdomain.com/webhook/…', type: 'text' as const },
      { key: 'secret', label: 'Shared secret (optional)', placeholder: 'Sent as X-Karuna-Secret header', type: 'password' as const },
    ],
  },
];

export function AgentSetupTab({ patientName, whatsappNumber, consentStatus }: WhatsAppTabProps) {
  const isConnected = consentStatus === 'granted';
  const isPending = !consentStatus || consentStatus === 'pending';
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [agentFields, setAgentFields] = useState<Record<string, Record<string, string>>>({});
  const [saved, setSaved] = useState<string | null>(null);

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

      {/* Personal agent configuration */}
      <div className="card">
        <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.25rem' }}>Personal AI agent</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Connect a personal AI agent so {patientName} can have conversations, ask questions, or trigger automations — all within WhatsApp.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {AGENTS.map((agent) => {
            const isOpen = selectedAgent === agent.id;
            const fields = agentFields[agent.id] || {};
            const hasValues = agent.fields.every(f => !!fields[f.key]);

            return (
              <div key={agent.id} style={{
                border: `1px solid ${isOpen ? 'var(--primary)' : 'var(--border)'}`,
                borderRadius: '10px',
                overflow: 'hidden',
                transition: 'border-color 0.15s',
              }}>
                <button
                  onClick={() => setSelectedAgent(isOpen ? null : agent.id)}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.875rem 1rem', background: 'none', border: 'none',
                    cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{
                    width: '36px', height: '36px', borderRadius: '8px',
                    background: 'var(--bg-secondary)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '1.1rem', flexShrink: 0,
                  }}>{agent.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)' }}>{agent.name}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{agent.provider}</div>
                  </div>
                  {saved === agent.id && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: 600 }}>✓ Saved</span>
                  )}
                  {hasValues && saved !== agent.id && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 500 }}>Configured</span>
                  )}
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: '4px' }}>{isOpen ? '▲' : '▼'}</span>
                </button>

                {isOpen && (
                  <div style={{ padding: '0 1rem 1rem', borderTop: '1px solid var(--border)' }}>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0.75rem 0 1rem', lineHeight: 1.55 }}>
                      {agent.description}
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {agent.fields.map((f) => (
                        <div key={f.key}>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 500, marginBottom: '4px', color: 'var(--text-secondary)' }}>
                            {f.label}
                          </label>
                          <input
                            type={f.type}
                            value={fields[f.key] || ''}
                            onChange={(e) => setAgentFields(prev => ({
                              ...prev,
                              [agent.id]: { ...prev[agent.id], [f.key]: e.target.value },
                            }))}
                            placeholder={f.placeholder}
                            className="form-control"
                            style={{ fontSize: '0.875rem', fontFamily: f.type === 'password' ? 'monospace' : undefined }}
                          />
                        </div>
                      ))}
                      <button
                        className="btn btn-primary"
                        style={{ alignSelf: 'flex-start', marginTop: '0.25rem' }}
                        onClick={() => {
                          setSaved(agent.id);
                          setTimeout(() => setSaved(null), 3000);
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
