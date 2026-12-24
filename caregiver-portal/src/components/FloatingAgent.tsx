import { useState, useRef, useEffect } from 'react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const PORTAL_HELP: Record<string, string> = {
  'emergency contact': 'To add an emergency contact: go to a Care Circle → open the Vault tab → scroll to Emergency Contacts → click "Add contact". To edit one, click the pencil icon on the contact card.',
  'medication': 'To add a medication: Care Circle → Vault tab → Medications section → "Add medication". You can set dosage, frequency, refill date, and stock count.',
  'appointment': 'To add an appointment: Care Circle → Vault tab → Appointments section → "Book appointment". Fill in doctor, date, time, purpose and location.',
  'doctor': 'To add a doctor: Care Circle → Vault tab → Doctors section → "Add doctor". You can store their speciality, clinic, phone, and notes.',
  'note': 'To add a care note: Care Circle → Notes tab → "New note". Choose a category (Medical, Behaviour, Mood, Nutrition, etc.) and mark it resolved when it\'s been acted on.',
  'invite': 'To invite a co-caregiver: open a Care Circle → Members tab → "Invite caregiver". Enter their email and they\'ll get an invite link.',
  'whatsapp': 'Your parent\'s WhatsApp number is set during care circle setup. To view or update it: open a Care Circle → WhatsApp tab. The number is what Karuna uses to send reminders.',
  'account': 'Your account settings — name, password, and notification preferences — are in the Account page. Click your name or the account icon in the top nav.',
  'circle': 'A Care Circle represents one person in your care (e.g. your parent). You can have multiple circles. Create one from the Dashboard by clicking "+ New Care Circle".',
  'document': 'To add a document: Care Circle → Vault tab → Documents section → "Add document". Supports PDFs and images. Mark sensitive docs with the lock toggle.',
  'delete circle': 'To delete a care circle: open the circle → click Settings (gear icon) in the top-right → scroll to the bottom → "Delete circle". This is permanent.',
};

function getHelpResponse(query: string): string {
  const q = query.toLowerCase();
  for (const [keyword, response] of Object.entries(PORTAL_HELP)) {
    if (q.includes(keyword)) return response;
  }
  return "I can help you with: adding medications, emergency contacts, appointments, documents, inviting caregivers, and account settings. What would you like help with?";
}

const SUGGESTIONS = [
  'How do I add an emergency contact?',
  'How do I invite another caregiver?',
  'How do I add a medication?',
  'How do I add a document?',
];

export default function FloatingAgent() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(prev => !prev);
      }
      if (e.key === 'Escape' && open) setOpen(false);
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
          content: "Hi! I'm your Karuna co-pilot.\n\nAsk me anything about the portal — medications, emergency contacts, documents, inviting caregivers, and more.",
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
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setLoading(true);
    await new Promise(r => setTimeout(r, 350));
    setMessages(prev => [...prev, { role: 'assistant', content: getHelpResponse(text) }]);
    setLoading(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          title="Karuna co-pilot (⌘K)"
          style={{
            position: 'fixed', bottom: '24px', right: '24px',
            width: '52px', height: '52px', borderRadius: '50%',
            background: 'var(--primary)', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 16px rgba(74,144,164,0.4)', zIndex: 1000,
            fontSize: '20px', transition: 'transform 0.15s, box-shadow 0.15s',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.08)';
            (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 6px 24px rgba(74,144,164,0.55)';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)';
            (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 16px rgba(74,144,164,0.4)';
          }}
        >
          🤖
        </button>
      )}

      {open && (
        <div style={{
          position: 'fixed', bottom: '24px', right: '24px',
          width: '380px', maxWidth: 'calc(100vw - 32px)',
          height: '500px', maxHeight: 'calc(100vh - 80px)',
          background: 'var(--bg-primary)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          display: 'flex', flexDirection: 'column',
          boxShadow: '0 8px 40px rgba(0,0,0,0.15)',
          zIndex: 1000, overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            padding: '12px 14px', borderBottom: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', gap: '10px',
            background: 'var(--bg-primary)', flexShrink: 0,
          }}>
            <div style={{
              width: '30px', height: '30px', borderRadius: '50%',
              background: 'var(--primary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '14px', flexShrink: 0,
            }}>🤖</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)' }}>Karuna Co-pilot</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Portal guide · ⌘K to toggle</div>
            </div>
            <button
              onClick={() => setOpen(false)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '20px', lineHeight: 1, padding: '2px 4px' }}
            >×</button>
          </div>

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {messages.map((m, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                <div style={{
                  maxWidth: '88%', padding: '9px 12px',
                  borderRadius: m.role === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                  background: m.role === 'user' ? 'var(--primary)' : 'var(--bg-secondary)',
                  color: m.role === 'user' ? '#fff' : 'var(--text-primary)',
                  fontSize: '0.83rem', lineHeight: 1.55,
                  border: m.role === 'assistant' ? '1px solid var(--border)' : 'none',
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
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                  color: 'var(--text-muted)', fontSize: '0.83rem',
                }}>Thinking…</div>
              </div>
            )}

            {messages.length === 1 && !loading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '4px' }}>
                {SUGGESTIONS.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => { setInput(s); setTimeout(() => inputRef.current?.focus(), 50); }}
                    style={{
                      background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                      borderRadius: '8px', padding: '7px 11px',
                      color: 'var(--text-secondary)', fontSize: '0.77rem', cursor: 'pointer',
                      textAlign: 'left', transition: 'border-color 0.15s',
                    }}
                    onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--primary)')}
                    onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)')}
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
            padding: '10px 12px', borderTop: '1px solid var(--border)',
            display: 'flex', gap: '8px', flexShrink: 0,
            background: 'var(--bg-primary)',
          }}>
            <input
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything about the portal…"
              disabled={loading}
              style={{
                flex: 1, background: 'var(--bg-secondary)',
                border: '1px solid var(--border)', borderRadius: '8px',
                padding: '8px 12px', color: 'var(--text-primary)',
                fontSize: '0.83rem', outline: 'none', fontFamily: 'inherit',
              }}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || loading}
              style={{
                background: input.trim() && !loading ? 'var(--primary)' : 'var(--bg-tertiary)',
                border: 'none', borderRadius: '8px',
                width: '36px', height: '36px',
                cursor: input.trim() && !loading ? 'pointer' : 'default',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: input.trim() && !loading ? '#fff' : 'var(--text-muted)',
                fontSize: '15px', flexShrink: 0, transition: 'background 0.15s',
              }}
            >↑</button>
          </div>
        </div>
      )}
    </>
  );
}
