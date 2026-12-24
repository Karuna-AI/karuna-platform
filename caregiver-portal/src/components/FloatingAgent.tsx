import { useState, useRef, useEffect } from 'react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const PORTAL_HELP: Record<string, string> = {
  'emergency contact': 'To add an emergency contact: go to a Care Circle → open the Vault tab → scroll to Emergency Contacts → click "Add contact". To delete one, hover the row and click the trash icon.',
  'medication': 'To add a medication: Care Circle → Vault tab → Medications section → "Add medication". You can set dosage, frequency, refill date, and stock count.',
  'api key': 'The server uses AI provider API keys set in your server environment. For Railway deployments, go to your Railway dashboard → your server service → Variables, and add ANTHROPIC_API_KEY, OPENAI_API_KEY, or GOOGLE_AI_API_KEY.',
  'appointment': 'To add an appointment: Care Circle → Vault tab → Appointments section → "Book appointment". Fill in doctor, date, time, purpose and location.',
  'doctor': 'To add a doctor: Care Circle → Vault tab → Doctors section → "Add doctor". You can store their speciality, clinic, phone, and notes.',
  'note': 'To add a care note: Care Circle → Notes tab → "New note". Choose a category (Medical, Behaviour, Mood, Nutrition, etc.) and mark it resolved when it\'s been acted on.',
  'invite': 'To invite a co-caregiver: open a Care Circle → Members section → "Invite caregiver". Enter their email and they\'ll get an invite link.',
  'whatsapp': 'Karuna sends WhatsApp messages using your server\'s configured WAHA or Twilio WhatsApp integration. Check your server environment variables for WAHA_BASE_URL and WAHA_API_KEY.',
  'account': 'Your account settings — name, email, password, and notification preferences — are in the Account page. Click your name in the top nav.',
  'circle': 'A Care Circle represents one person in your care (e.g. your parents). You can have multiple circles. Create one from the Dashboard by clicking "Create care circle".',
};

function getHelpResponse(query: string): string {
  const q = query.toLowerCase();
  for (const [keyword, response] of Object.entries(PORTAL_HELP)) {
    if (q.includes(keyword)) return response;
  }
  return "I can help you with: adding medications, emergency contacts, appointments, doctors, care notes, inviting caregivers, API keys, WhatsApp setup, and account settings. What would you like help with?";
}

const SUGGESTIONS = [
  'How do I add an emergency contact?',
  'How do I set up API keys?',
  'How do I invite another caregiver?',
  'How do I add a medication?',
];

export default function FloatingAgent() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Cmd+K / Ctrl+K to toggle
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(prev => !prev);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
      if (messages.length === 0) {
        setMessages([{
          role: 'assistant',
          content: "Hi! I'm your Karuna co-pilot 🤖\n\nAsk me anything about the portal — how to add medications, emergency contacts, invite caregivers, set up API keys, and more.",
        }]);
      }
    }
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    setInput('');
    const userMsg: Message = { role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    // Simulate a brief delay for a natural feel
    await new Promise(r => setTimeout(r, 400));
    const reply = getHelpResponse(text);
    setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
    setLoading(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          title="Karuna co-pilot (⌘K)"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            width: '52px',
            height: '52px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #25d366, #1a7a3a)',
            border: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 16px rgba(37,211,102,0.4)',
            zIndex: 1000,
            fontSize: '20px',
            transition: 'transform 0.15s, box-shadow 0.15s',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.08)';
            (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 6px 24px rgba(37,211,102,0.5)';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)';
            (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 16px rgba(37,211,102,0.4)';
          }}
        >
          🤖
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '380px',
          maxWidth: 'calc(100vw - 32px)',
          height: '500px',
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
            padding: '12px 14px',
            borderBottom: '1px solid #2d3148',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: '#1a1d27',
            flexShrink: 0,
          }}>
            <div style={{
              width: '30px', height: '30px', borderRadius: '50%',
              background: 'linear-gradient(135deg,#25d366,#1a7a3a)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '14px', flexShrink: 0,
            }}>🤖</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, color: '#e8eaf0' }}>Karuna Co-pilot</div>
              <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>Portal guide · ⌘K to toggle</div>
            </div>
            <button
              onClick={() => setOpen(false)}
              style={{ background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', fontSize: '18px', lineHeight: 1, padding: '2px 4px' }}
            >×</button>
          </div>

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {messages.map((m, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                <div style={{
                  maxWidth: '88%',
                  padding: '9px 12px',
                  borderRadius: m.role === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                  background: m.role === 'user' ? 'linear-gradient(135deg,#25d366,#1a7a3a)' : '#22263a',
                  color: '#e8eaf0',
                  fontSize: '0.83rem',
                  lineHeight: 1.55,
                  border: m.role === 'assistant' ? '1px solid #2d3148' : 'none',
                  whiteSpace: 'pre-wrap',
                }}>
                  {m.content}
                </div>
              </div>
            ))}

            {loading && (
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div style={{
                  padding: '9px 12px', borderRadius: '14px 14px 14px 2px',
                  background: '#22263a', border: '1px solid #2d3148',
                  color: '#6b7280', fontSize: '0.83rem',
                }}>
                  Thinking…
                </div>
              </div>
            )}

            {/* Suggestion chips after first message only */}
            {messages.length === 1 && !loading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '4px' }}>
                {SUGGESTIONS.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => { setInput(s); setTimeout(() => inputRef.current?.focus(), 50); }}
                    style={{
                      background: '#22263a', border: '1px solid #2d3148',
                      borderRadius: '8px', padding: '7px 11px',
                      color: '#a0aec0', fontSize: '0.77rem', cursor: 'pointer',
                      textAlign: 'left', transition: 'border-color 0.15s',
                    }}
                    onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.borderColor = '#25d366')}
                    onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.borderColor = '#2d3148')}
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
            padding: '10px 12px',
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
              placeholder="Ask anything about the portal…"
              disabled={loading}
              style={{
                flex: 1, background: '#22263a', border: '1px solid #2d3148',
                borderRadius: '8px', padding: '8px 12px',
                color: '#e8eaf0', fontSize: '0.83rem',
                outline: 'none', fontFamily: 'inherit',
              }}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || loading}
              style={{
                background: input.trim() && !loading ? 'linear-gradient(135deg,#25d366,#1a7a3a)' : '#2d3148',
                border: 'none', borderRadius: '8px',
                width: '36px', height: '36px',
                cursor: input.trim() && !loading ? 'pointer' : 'default',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '15px', flexShrink: 0,
                transition: 'background 0.15s',
              }}
            >
              ↑
            </button>
          </div>
        </div>
      )}
    </>
  );
}
