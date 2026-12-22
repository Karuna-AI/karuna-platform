import { useState, useRef, useEffect } from 'react';
import api from '../../services/api';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface AgentChatProps {
  circleId: string;
  patientName: string;
}

const PROVIDERS = [
  { key: 'anthropic', name: 'Claude', description: 'by Anthropic', emoji: '⚡' },
  { key: 'openai', name: 'GPT-4o', description: 'by OpenAI', emoji: '🤖' },
  { key: 'gemini', name: 'Gemini', description: 'by Google', emoji: '✨' },
];

function ProviderSelector({ onSelect }: { onSelect: (provider: string) => void }) {
  return (
    <div style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ marginBottom: '4px' }}>
        <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#e8eaf0', marginBottom: '4px' }}>Choose your AI</div>
        <div style={{ fontSize: '0.78rem', color: '#6b7280' }}>Bring your own agent — pick the AI you trust</div>
      </div>
      {PROVIDERS.map(p => (
        <button
          key={p.key}
          onClick={() => onSelect(p.key)}
          style={{
            display: 'flex', alignItems: 'center', gap: '12px',
            padding: '12px 16px', borderRadius: '10px',
            background: '#22263a', border: '1px solid #2d3148',
            cursor: 'pointer', textAlign: 'left',
            transition: 'border-color 0.15s, background 0.15s',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#25d366'; (e.currentTarget as HTMLButtonElement).style.background = '#1e2437'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = '#2d3148'; (e.currentTarget as HTMLButtonElement).style.background = '#22263a'; }}
        >
          <span style={{ fontSize: '22px', lineHeight: 1 }}>{p.emoji}</span>
          <div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#e8eaf0' }}>{p.name}</div>
            <div style={{ fontSize: '0.74rem', color: '#6b7280' }}>{p.description}</div>
          </div>
        </button>
      ))}
      <p style={{ fontSize: '0.72rem', color: '#4b5563', marginTop: '4px', textAlign: 'center' }}>
        Provider uses your server's configured API key
      </p>
    </div>
  );
}

export default function AgentChat({ circleId, patientName }: AgentChatProps) {
  const [open, setOpen] = useState(false);
  const storageKey = `karuna_ai_provider_${circleId}`;
  const [provider, setProvider] = useState<string | null>(() => localStorage.getItem(storageKey));
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const providerLabel = PROVIDERS.find(p => p.key === provider)?.name ?? 'AI';

  useEffect(() => {
    if (open && provider) {
      setTimeout(() => inputRef.current?.focus(), 100);
      if (messages.length === 0) {
        setMessages([{
          role: 'assistant',
          text: `Hi! I'm Karuna (using ${providerLabel}). I have access to ${patientName}'s care information — medications, doctors, contacts, and documents. What would you like to know?`,
        }]);
      }
    }
  }, [open, provider]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function handleSelectProvider(p: string) {
    localStorage.setItem(storageKey, p);
    setProvider(p);
  }

  function handleSwitchProvider() {
    localStorage.removeItem(storageKey);
    setProvider(null);
    setMessages([]);
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    setInput('');
    setMessages(prev => [...prev, { role: 'user', text }]);
    setLoading(true);

    const result = await api.queryAgent(circleId, text, provider ?? undefined);

    if (result.success && result.data) {
      setMessages(prev => [...prev, { role: 'assistant', text: result.data!.reply }]);
    } else {
      const isNotConfigured = result.error?.toLowerCase().includes('not configured') || result.error?.toLowerCase().includes('api key');
      if (isNotConfigured) {
        // Clear cached provider so the selector is shown again
        localStorage.removeItem(storageKey);
        setProvider(null);
        setMessages([]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', text: 'Sorry, I couldn\'t get a response right now. Please try again.' }]);
      }
    }
    setLoading(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const SUGGESTIONS = [
    `What medications is ${patientName} on?`,
    'Any upcoming appointments?',
    'Who are the emergency contacts?',
  ];

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen(true)}
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #25d366, #1a7a3a)',
          border: 'none',
          cursor: 'pointer',
          display: open ? 'none' : 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 16px rgba(37,211,102,0.4)',
          zIndex: 1000,
          fontSize: '22px',
          transition: 'transform 0.15s',
        }}
        title={`Ask Karuna about ${patientName}`}
      >
        🤖
      </button>

      {/* Chat panel */}
      {open && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '380px',
          maxWidth: 'calc(100vw - 32px)',
          height: '520px',
          maxHeight: 'calc(100vh - 80px)',
          background: '#1a1d27',
          border: '1px solid #2d3148',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 8px 40px rgba(0,0,0,0.5)',
          zIndex: 1000,
          overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            padding: '14px 16px',
            borderBottom: '1px solid #2d3148',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: '#1a1d27',
            flexShrink: 0,
          }}>
            <div style={{
              width: '32px', height: '32px', borderRadius: '50%',
              background: 'linear-gradient(135deg,#25d366,#1a7a3a)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '15px', flexShrink: 0,
            }}>🤖</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#e8eaf0' }}>Karuna AI</div>
              <div style={{ fontSize: '0.72rem', color: '#6b7280' }}>
                {provider ? (
                  <>
                    {providerLabel} · {patientName}'s care data ·{' '}
                    <span
                      onClick={handleSwitchProvider}
                      style={{ color: '#25d366', cursor: 'pointer', textDecoration: 'underline' }}
                    >switch</span>
                  </>
                ) : `Knows ${patientName}'s care data`}
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              style={{ background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', fontSize: '18px', lineHeight: 1, padding: '2px 4px' }}
            >×</button>
          </div>

          {/* Provider selector — shown when no provider chosen yet */}
          {!provider ? (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <ProviderSelector onSelect={handleSelectProvider} />
            </div>
          ) : (
            <>
              {/* Messages */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {messages.map((m, i) => (
                  <div key={i} style={{
                    display: 'flex',
                    justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start',
                  }}>
                    <div style={{
                      maxWidth: '85%',
                      padding: '10px 13px',
                      borderRadius: m.role === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                      background: m.role === 'user' ? 'linear-gradient(135deg,#25d366,#1a7a3a)' : '#22263a',
                      color: '#e8eaf0',
                      fontSize: '0.84rem',
                      lineHeight: 1.55,
                      border: m.role === 'assistant' ? '1px solid #2d3148' : 'none',
                    }}>
                      {m.text}
                    </div>
                  </div>
                ))}

                {loading && (
                  <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                    <div style={{
                      padding: '10px 13px', borderRadius: '14px 14px 14px 2px',
                      background: '#22263a', border: '1px solid #2d3148',
                      color: '#6b7280', fontSize: '0.84rem',
                    }}>
                      Thinking…
                    </div>
                  </div>
                )}

                {/* Suggestions (shown only when only the welcome message is there) */}
                {messages.length === 1 && !loading && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                    {SUGGESTIONS.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => { setInput(s); setTimeout(() => inputRef.current?.focus(), 50); }}
                        style={{
                          background: '#22263a', border: '1px solid #2d3148',
                          borderRadius: '8px', padding: '8px 12px',
                          color: '#a0aec0', fontSize: '0.78rem', cursor: 'pointer',
                          textAlign: 'left', transition: 'border-color 0.15s',
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}

                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <div style={{
                padding: '12px',
                borderTop: '1px solid #2d3148',
                display: 'flex',
                gap: '8px',
                flexShrink: 0,
                background: '#1a1d27',
              }}>
                <input
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Ask about ${patientName}…`}
                  disabled={loading}
                  style={{
                    flex: 1, background: '#22263a', border: '1px solid #2d3148',
                    borderRadius: '8px', padding: '8px 12px',
                    color: '#e8eaf0', fontSize: '0.84rem',
                    outline: 'none', fontFamily: 'inherit',
                  }}
                />
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || loading}
                  style={{
                    background: input.trim() && !loading ? 'linear-gradient(135deg,#25d366,#1a7a3a)' : '#2d3148',
                    border: 'none', borderRadius: '8px',
                    width: '38px', height: '38px',
                    cursor: input.trim() && !loading ? 'pointer' : 'default',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '16px', flexShrink: 0,
                    transition: 'background 0.15s',
                  }}
                >
                  ↑
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
