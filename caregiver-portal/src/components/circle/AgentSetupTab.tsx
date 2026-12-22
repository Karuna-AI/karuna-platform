import { useState, useEffect } from 'react';
import api, { AgentConfig } from '../../services/api';

const AGENT_TYPES = [
  {
    key: 'claude_duet',
    name: 'Claude Duet',
    by: 'Anthropic',
    description: 'Computer use, web browsing, task automation',
    emoji: '⚡',
    apiKeyLabel: 'Anthropic API Key',
    apiKeyPlaceholder: 'sk-ant-...',
    docsUrl: 'https://www.anthropic.com',
  },
  {
    key: 'gemini_personal',
    name: 'Gemini Personal',
    by: 'Google',
    description: 'Google ecosystem integration, search, Gmail, Maps',
    emoji: '✨',
    apiKeyLabel: 'Gemini API Key',
    apiKeyPlaceholder: 'AIza...',
    docsUrl: 'https://ai.google.dev',
  },
  {
    key: 'muse',
    name: 'Muse',
    by: 'Meta',
    description: 'Meta AI personal agent',
    emoji: '🎭',
    apiKeyLabel: 'Muse API Key',
    apiKeyPlaceholder: 'Enter your Muse API key',
    docsUrl: 'https://ai.meta.com',
  },
  {
    key: 'instinct',
    name: 'Instinct',
    by: 'Instinct AI',
    description: 'Personal AI agent for everyday tasks',
    emoji: '🧠',
    apiKeyLabel: 'Instinct API Key',
    apiKeyPlaceholder: 'Enter your Instinct API key',
    docsUrl: 'https://instinct.ai',
  },
  {
    key: 'custom_webhook',
    name: 'Custom Webhook',
    by: 'Your own agent',
    description: 'Connect any agent via webhook (n8n, Zapier, Make, or custom)',
    emoji: '🔗',
    apiKeyLabel: null,
    apiKeyPlaceholder: null,
    docsUrl: null,
  },
];

const PERMISSIONS: Array<{ key: keyof AgentConfig['permissions']; label: string; description: string; risky?: boolean }> = [
  { key: 'book_rides', label: 'Book rides', description: 'Uber, Ola, auto bookings' },
  { key: 'order_food', label: 'Order food', description: 'Zomato, Swiggy, Blinkit orders' },
  { key: 'pharmacy_refills', label: 'Pharmacy refills', description: 'Reorder prescriptions from saved pharmacy' },
  { key: 'online_shopping', label: 'Online shopping', description: 'Amazon, Flipkart — approved lists only' },
  { key: 'appointments', label: 'Book appointments', description: 'Doctor & service appointments' },
  { key: 'financial_transactions', label: 'Financial transactions', description: 'Payments, transfers — caregiver approval required', risky: true },
];

function ContextEditor({ context, onChange }: { context: Record<string, string>; onChange: (c: Record<string, string>) => void }) {
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  return (
    <div>
      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
        Context the agent can reference — saved accounts, preferences, common destinations.
      </p>
      {Object.entries(context).map(([k, v]) => (
        <div key={k} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.4rem' }}>
          <span style={{ flex: 1, fontSize: '0.82rem', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{k}</span>
          <span style={{ flex: 2, fontSize: '0.82rem', color: 'var(--text-primary)' }}>{v}</span>
          <button
            onClick={() => { const c = { ...context }; delete c[k]; onChange(c); }}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem', padding: '2px 6px' }}
          >✕</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
        <input
          className="form-input"
          placeholder="Key (e.g. Amazon account)"
          value={key}
          onChange={e => setKey(e.target.value)}
          style={{ flex: 1, fontSize: '0.82rem' }}
        />
        <input
          className="form-input"
          placeholder="Value (e.g. aai@gmail.com)"
          value={value}
          onChange={e => setValue(e.target.value)}
          style={{ flex: 2, fontSize: '0.82rem' }}
        />
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => {
            if (!key.trim() || !value.trim()) return;
            onChange({ ...context, [key.trim()]: value.trim() });
            setKey(''); setValue('');
          }}
        >Add</button>
      </div>
    </div>
  );
}

export function AgentSetupTab({ circleId, patientName }: { circleId: string; patientName: string }) {
  const [config, setConfig] = useState<Partial<AgentConfig> & { apiKey?: string }>({
    agentType: '',
    permissions: {},
    context: {},
    isActive: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.getAgentConfig(circleId).then(result => {
      if (result.success && result.data) {
        setConfig({
          agentType: result.data.agentType,
          webhookUrl: result.data.webhookUrl,
          model: result.data.model,
          permissions: result.data.permissions || {},
          context: result.data.context || {},
          isActive: result.data.isActive,
          hasApiKey: result.data.hasApiKey,
          lastTestedAt: result.data.lastTestedAt,
          lastTestResult: result.data.lastTestResult,
        });
      }
      setLoading(false);
    });
  }, [circleId]);

  const selectedType = AGENT_TYPES.find(t => t.key === config.agentType);

  const handleSave = async () => {
    if (!config.agentType) { setError('Select an agent type first'); return; }
    if (config.agentType === 'custom_webhook' && !config.webhookUrl) { setError('Webhook URL is required'); return; }
    setSaving(true); setError(''); setSaved(false);
    const result = await api.saveAgentConfig(circleId, config);
    setSaving(false);
    if (result.success) {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      setConfig(prev => ({ ...prev, hasApiKey: !!(config.apiKey || prev.hasApiKey), apiKey: '' }));
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  const handleTest = async () => {
    setTesting(true); setTestResult(null);
    const result = await api.testAgentConfig(circleId);
    setTesting(false);
    setTestResult({ ok: result.success, message: result.data?.message || result.error || 'Unknown result' });
  };

  if (loading) return <div style={{ textAlign: 'center', padding: '3rem' }}><div className="spinner" /></div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '700px' }}>

      {/* Header */}
      <div>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.25rem' }}>Personal AI Agent</h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          Connect {patientName}'s personal AI agent. When {patientName} asks to book a ride, refill a prescription, or order food on WhatsApp —
          this agent handles it automatically in the background.
        </p>
      </div>

      {/* Agent type selection */}
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: '1rem' }}>1. Choose your agent</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {AGENT_TYPES.map(type => (
            <button
              key={type.key}
              onClick={() => setConfig(prev => ({ ...prev, agentType: type.key }))}
              style={{
                display: 'flex', alignItems: 'center', gap: '1rem',
                padding: '0.875rem 1rem', borderRadius: '10px', textAlign: 'left',
                border: `1.5px solid ${config.agentType === type.key ? 'var(--primary)' : 'var(--border)'}`,
                background: config.agentType === type.key ? 'var(--primary-bg, rgba(37,211,102,0.08))' : 'var(--bg-secondary)',
                cursor: 'pointer', transition: 'border-color 0.15s, background 0.15s',
              }}
            >
              <span style={{ fontSize: '24px', flexShrink: 0 }}>{type.emoji}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{type.name}
                  <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: '0.5rem', fontSize: '0.78rem' }}>by {type.by}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{type.description}</div>
              </div>
              {config.agentType === type.key && (
                <span style={{ color: 'var(--primary)', fontSize: '1.1rem', flexShrink: 0 }}>✓</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Connection credentials */}
      {config.agentType && (
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '1rem' }}>2. Connect</h3>
          {config.agentType === 'custom_webhook' ? (
            <div className="form-group">
              <label className="form-label">Webhook URL</label>
              <input
                className="form-input"
                type="url"
                placeholder="https://your-agent.example.com/karuna-webhook"
                value={config.webhookUrl || ''}
                onChange={e => setConfig(prev => ({ ...prev, webhookUrl: e.target.value }))}
              />
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                Karuna will POST task requests here: <code style={{ fontSize: '0.74rem' }}>{`{ task, patientName, context }`}</code>
              </p>
            </div>
          ) : selectedType?.apiKeyLabel ? (
            <div className="form-group">
              <label className="form-label">{selectedType.apiKeyLabel}</label>
              <input
                className="form-input"
                type="password"
                placeholder={config.hasApiKey ? '••••••••••••  (key stored — enter new one to replace)' : selectedType.apiKeyPlaceholder || ''}
                value={config.apiKey || ''}
                onChange={e => setConfig(prev => ({ ...prev, apiKey: e.target.value }))}
              />
              {selectedType.docsUrl && (
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                  Get your API key at <a href={selectedType.docsUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>{selectedType.docsUrl}</a>
                </p>
              )}
            </div>
          ) : null}

          <div className="form-group">
            <label className="form-label">Model override <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
            <input
              className="form-input"
              placeholder="e.g. claude-sonnet-5-5 — leave blank for default"
              value={config.model || ''}
              onChange={e => setConfig(prev => ({ ...prev, model: e.target.value }))}
            />
          </div>
        </div>
      )}

      {/* Permissions */}
      {config.agentType && (
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '0.25rem' }}>3. Permissions</h3>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            What is this agent allowed to do on {patientName}'s behalf?
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {PERMISSIONS.map(perm => (
              <label key={perm.key} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!(config.permissions as any)?.[perm.key]}
                  onChange={e => setConfig(prev => ({
                    ...prev,
                    permissions: { ...prev.permissions, [perm.key]: e.target.checked },
                  }))}
                  style={{ marginTop: '2px', flexShrink: 0, accentColor: 'var(--primary)', width: '16px', height: '16px' }}
                />
                <div>
                  <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>
                    {perm.label}
                    {perm.risky && <span style={{ marginLeft: '0.5rem', fontSize: '0.72rem', color: 'var(--warning, #f59e0b)', background: 'rgba(245,158,11,0.12)', padding: '1px 6px', borderRadius: '4px' }}>Needs approval</span>}
                  </span>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>{perm.description}</p>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Context */}
      {config.agentType && (
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '0.5rem' }}>4. Saved context</h3>
          <ContextEditor
            context={(config.context as Record<string, string>) || {}}
            onChange={ctx => setConfig(prev => ({ ...prev, context: ctx }))}
          />
        </div>
      )}

      {/* Save + Test */}
      {config.agentType && (
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {error && <p style={{ color: 'var(--error)', fontSize: '0.875rem', margin: 0, flex: '1 1 100%' }}>{error}</p>}
          {saved && <p style={{ color: 'var(--success, #22c55e)', fontSize: '0.875rem', margin: 0, flex: '1 1 100%' }}>✓ Agent settings saved</p>}
          {testResult && (
            <p style={{ color: testResult.ok ? 'var(--success, #22c55e)' : 'var(--error)', fontSize: '0.875rem', margin: 0, flex: '1 1 100%' }}>
              {testResult.ok ? '✓' : '✗'} {testResult.message}
            </p>
          )}
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save agent settings'}
          </button>
          {config.hasApiKey && (
            <button className="btn btn-secondary" onClick={handleTest} disabled={testing}>
              {testing ? 'Testing…' : '🔌 Test connection'}
            </button>
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', cursor: 'pointer', marginLeft: 'auto' }}>
            <input
              type="checkbox"
              checked={config.isActive !== false}
              onChange={e => setConfig(prev => ({ ...prev, isActive: e.target.checked }))}
              style={{ accentColor: 'var(--primary)', width: '16px', height: '16px' }}
            />
            Agent active
          </label>
        </div>
      )}

      {/* How it works */}
      <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '10px', fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
        <strong style={{ color: 'var(--text-primary)' }}>How it works</strong>
        <ol style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem' }}>
          <li>{patientName} sends a WhatsApp message: <em>"Book me an Uber to the hospital at 3pm"</em></li>
          <li>Karuna identifies this as an action request (not just a question)</li>
          <li>Your connected agent executes the task using the saved context and permissions above</li>
          <li>{patientName} gets a reply: <em>"Done! Uber booked, driver arriving at 3pm"</em></li>
        </ol>
      </div>
    </div>
  );
}
