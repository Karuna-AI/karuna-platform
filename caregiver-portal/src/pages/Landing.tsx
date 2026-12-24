import { useState } from 'react';
import { Link } from 'react-router-dom';

// ─── Brand tokens (matches portal CSS vars) ───────────────────────────────────
const C = {
  primary:   '#4A90A4',
  primaryDk: '#357A8A',
  bg:        '#0d1117',
  surface:   '#161b22',
  surfaceUp: '#1c2128',
  border:    '#30363d',
  text:      '#e6edf3',
  muted:     '#7d8590',
  faint:     '#3d444d',
};

// ─── Module demo ──────────────────────────────────────────────────────────────

type ModuleStatus = 'active' | 'idle' | 'setup';

interface Module {
  id: string;
  icon: string;
  label: string;
  status: ModuleStatus;
  lastEvent: string;
  detail: string;
  exampleMessage: string;
}

const INITIAL_MODULES: Module[] = [
  {
    id: 'medicine',
    icon: '💊',
    label: 'Medicine reminders',
    status: 'active',
    lastEvent: 'Sent 8:02 am',
    detail: 'Karuna messages your parent at the right time each day — morning, afternoon, evening or night — and waits for their reply before marking it done.',
    exampleMessage: 'Good morning Aai 🌅 Time for your Metformin (500mg). Reply YES when done or SKIP if you need to skip. — Karuna',
  },
  {
    id: 'checkin',
    icon: '🌅',
    label: 'Morning check-in',
    status: 'active',
    lastEvent: 'Replied 7:44 am',
    detail: 'A warm daily check-in. Karuna asks how they\'re feeling and flags it for you if they don\'t respond by a set time.',
    exampleMessage: 'Good morning Aai 😊 How are you feeling today? Reply 1 for Good, 2 for OK, 3 for Not great. — Karuna',
  },
  {
    id: 'appointments',
    icon: '📅',
    label: 'Appointment reminders',
    status: 'idle',
    lastEvent: 'Next: Jan 3',
    detail: 'Karuna reminds your parent 24 hours and 2 hours before each appointment — no calendar app needed on their side.',
    exampleMessage: 'Reminder Aai: Cardiology appointment tomorrow at 11am, Apollo Hospital. Need anything before you go? — Karuna',
  },
  {
    id: 'alerts',
    icon: '🔔',
    label: 'Caregiver alerts',
    status: 'active',
    lastEvent: 'Quiet today',
    detail: 'If your parent misses a medicine dose or doesn\'t respond to a check-in, Karuna alerts you immediately on WhatsApp.',
    exampleMessage: '⚠️ Aai hasn\'t responded to her 2pm medicine reminder (Aspirin). Last seen: 1:30pm. Tap to view — Karuna',
  },
  {
    id: 'health',
    icon: '📊',
    label: 'Health log prompts',
    status: 'idle',
    lastEvent: 'No data yet',
    detail: 'Ask your parent to log BP, blood sugar or weight via WhatsApp. Karuna organises the readings in their care vault.',
    exampleMessage: 'Aai, can you check your BP today? Reply with the reading (e.g. 128/82) and we\'ll track it for you. — Karuna',
  },
  {
    id: 'emergency',
    icon: '🆘',
    label: 'Emergency contacts',
    status: 'setup',
    lastEvent: 'Not configured',
    detail: 'If Karuna detects an emergency pattern — missed messages, no check-in response — it alerts your designated contacts.',
    exampleMessage: '🆘 Aai hasn\'t responded in 4+ hours and missed 2 medicine doses. Emergency contact Priya has been notified. — Karuna',
  },
];

const STATUS_DOT: Record<ModuleStatus, { color: string; label: string }> = {
  active: { color: '#3fb950', label: 'Active' },
  idle:   { color: '#d29922', label: 'Scheduled' },
  setup:  { color: '#7d8590', label: 'Not set up' },
};

function WhatsAppBubble({ text }: { text: string }) {
  return (
    <div style={{
      background: '#dcf8c6',
      borderRadius: '12px 12px 2px 12px',
      padding: '10px 14px',
      fontSize: '0.8rem',
      lineHeight: 1.5,
      color: '#111',
      boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
      marginLeft: 'auto',
      maxWidth: '100%',
    }}>
      {text}
      <div style={{ fontSize: '0.68rem', color: '#888', marginTop: '4px', textAlign: 'right' }}>
        {new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} ✓✓
      </div>
    </div>
  );
}

function PhoneFrame({ message }: { message: string }) {
  return (
    <div style={{
      width: '260px',
      background: '#ece5dd',
      borderRadius: '28px',
      border: `6px solid ${C.faint}`,
      boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      <div style={{ background: '#128c7e', padding: '8px 14px 6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: C.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
          👵
        </div>
        <div>
          <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#fff' }}>Aai</div>
          <div style={{ fontSize: '0.63rem', color: 'rgba(255,255,255,0.75)' }}>via Karuna</div>
        </div>
      </div>
      <div style={{ padding: '12px 10px', minHeight: '110px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
        <WhatsAppBubble text={message} />
      </div>
      <div style={{ background: '#f0f0f0', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ flex: 1, background: '#fff', borderRadius: '20px', padding: '5px 12px', fontSize: '0.72rem', color: '#aaa' }}>
          Reply…
        </div>
        <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#128c7e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
          🎤
        </div>
      </div>
    </div>
  );
}

function ModulePanel() {
  const [modules, setModules] = useState<Module[]>(INITIAL_MODULES);
  const [selectedId, setSelectedId] = useState<string>(INITIAL_MODULES[0].id);

  const selectedModule = modules.find(m => m.id === selectedId) || modules[0];

  const toggleModule = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setModules(prev => prev.map(m => {
      if (m.id !== id) return m;
      const nextStatus: ModuleStatus =
        m.status === 'active' ? 'idle' :
        m.status === 'idle' ? 'active' : 'active';
      return { ...m, status: nextStatus };
    }));
  };

  return (
    <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap', justifyContent: 'center' }}>
      {/* Module sidebar */}
      <div style={{
        background: C.surface,
        borderRadius: '14px',
        border: `1px solid ${C.border}`,
        width: '262px',
        overflow: 'hidden',
        boxShadow: '0 16px 48px rgba(0,0,0,0.3)',
      }}>
        <div style={{ padding: '10px 14px 8px', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ fontSize: '0.7rem', color: C.muted, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
            Agent modules
          </div>
          <div style={{ fontSize: '0.72rem', color: C.faint, marginTop: '1px' }}>Aai's Care Circle</div>
        </div>
        {modules.map(m => {
          const dot = STATUS_DOT[m.status];
          const isSelected = m.id === selectedId;
          return (
            <div
              key={m.id}
              onClick={() => setSelectedId(m.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: '9px',
                padding: '9px 14px',
                cursor: 'pointer',
                background: isSelected ? C.surfaceUp : 'transparent',
                borderLeft: isSelected ? `3px solid ${C.primary}` : '3px solid transparent',
                transition: 'background 0.12s',
              }}
            >
              <span style={{ fontSize: '17px', flexShrink: 0 }}>{m.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', color: C.text, fontWeight: isSelected ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {m.label}
                </div>
                <div style={{ fontSize: '0.66rem', color: C.faint, marginTop: '1px' }}>{m.lastEvent}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: dot.color }} />
                {m.status !== 'setup' ? (
                  <button
                    onClick={(e) => toggleModule(m.id, e)}
                    style={{
                      width: '26px', height: '14px', borderRadius: '7px',
                      background: m.status === 'active' ? C.primary : C.faint,
                      border: 'none', cursor: 'pointer', position: 'relative',
                      transition: 'background 0.2s', flexShrink: 0,
                    }}
                  >
                    <div style={{
                      position: 'absolute', top: '2px',
                      left: m.status === 'active' ? '12px' : '2px',
                      width: '10px', height: '10px', borderRadius: '50%',
                      background: '#fff', transition: 'left 0.2s',
                    }} />
                  </button>
                ) : (
                  <span style={{ fontSize: '0.62rem', color: '#d29922', background: 'rgba(210,153,34,0.1)', borderRadius: '4px', padding: '1px 5px' }}>Set up</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail + phone */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '300px', flex: 1 }}>
        <div style={{
          background: C.surface, borderRadius: '14px', border: `1px solid ${C.border}`,
          padding: '18px', boxShadow: '0 16px 48px rgba(0,0,0,0.25)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <span style={{ fontSize: '22px' }}>{selectedModule.icon}</span>
            <div>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: C.text }}>{selectedModule.label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                <div style={{ width: '5px', height: '5px', borderRadius: '50%', background: STATUS_DOT[selectedModule.status].color }} />
                <span style={{ fontSize: '0.68rem', color: C.muted }}>{STATUS_DOT[selectedModule.status].label}</span>
              </div>
            </div>
          </div>
          <p style={{ fontSize: '0.8rem', color: C.muted, lineHeight: 1.6, margin: 0 }}>
            {selectedModule.detail}
          </p>
        </div>
        <PhoneFrame message={selectedModule.exampleMessage} />
      </div>
    </div>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────

const pill: React.CSSProperties = {
  display: 'inline-block',
  fontSize: '0.72rem', fontWeight: 600,
  color: C.primary,
  background: `${C.primary}18`,
  borderRadius: '20px', padding: '4px 14px',
  textTransform: 'uppercase', letterSpacing: '0.08em',
};

const ctaBtn: React.CSSProperties = {
  display: 'inline-block', padding: '12px 28px',
  borderRadius: '8px', background: C.primary,
  color: '#fff', fontWeight: 700,
  fontSize: '0.95rem', textDecoration: 'none',
};

const ghostBtn: React.CSSProperties = {
  display: 'inline-block', padding: '12px 28px',
  borderRadius: '8px', background: 'transparent',
  color: C.muted, fontWeight: 500,
  fontSize: '0.95rem', textDecoration: 'none',
  border: `1px solid ${C.border}`,
};

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Landing() {
  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>

      {/* Nav */}
      <nav style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 2rem', height: '58px',
        borderBottom: `1px solid ${C.border}`,
        position: 'sticky', top: 0,
        background: `${C.bg}f2`,
        backdropFilter: 'blur(12px)', zIndex: 100,
      }}>
        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: C.primary, letterSpacing: '-0.02em' }}>
          Karuna
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Link to="/login" style={{ fontSize: '0.875rem', color: C.muted, textDecoration: 'none', padding: '6px 14px', borderRadius: '8px' }}>
            Sign in
          </Link>
          <Link to="/register" style={{ ...ctaBtn, padding: '7px 18px', fontSize: '0.875rem' }}>
            Get started →
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section style={{ textAlign: 'center', padding: '5rem 1.5rem 3rem' }}>
        <div style={pill}>WhatsApp-first family care</div>
        <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3.2rem)', fontWeight: 800, lineHeight: 1.1, margin: '1.25rem 0 1rem', letterSpacing: '-0.03em' }}>
          Your parents deserve care.<br />
          <span style={{ color: C.primary }}>You can't always be there.</span>
        </h1>
        <p style={{ fontSize: '1.05rem', color: C.muted, maxWidth: '500px', margin: '0 auto 2.5rem', lineHeight: 1.65 }}>
          Karuna is a care agent that runs on WhatsApp — sending medicine reminders, daily check-ins, and health prompts to your parents.
          You set it up. They just reply.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/register" style={ctaBtn}>Set up Karuna for your parents</Link>
          <a href="#how-it-works" style={ghostBtn}>See how it works</a>
        </div>
      </section>

      {/* Videos */}
      <section style={{ padding: '1rem 1.5rem 3.5rem' }}>
        <div style={{ maxWidth: '760px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 0.4rem' }}>
              See it in 60 seconds
            </h2>
            <p style={{ color: C.muted, fontSize: '0.875rem' }}>
              Your parent never downloads anything. You set it up for them.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
            {[
              { id: 'Q6p8bFm4Wmo', label: 'Set it up for them' },
              { id: 'cyY7EFLsRRQ', label: 'No new apps needed' },
            ].map(v => (
              <div key={v.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  borderRadius: '14px', overflow: 'hidden',
                  border: `1px solid ${C.border}`,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                  lineHeight: 0,
                }}>
                  <iframe
                    width="315"
                    height="560"
                    src={`https://www.youtube.com/embed/${v.id}`}
                    title={v.label}
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    style={{ display: 'block' }}
                  />
                </div>
                <span style={{ fontSize: '0.78rem', color: C.muted }}>{v.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How the agent connects */}
      <section id="how-it-works" style={{ padding: '3rem 1.5rem', background: C.surface, borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ maxWidth: '760px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div style={pill}>How the agent connects</div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '1rem 0 0.5rem' }}>
              Your parent just needs WhatsApp. That's it.
            </h2>
            <p style={{ color: C.muted, fontSize: '0.875rem', maxWidth: '460px', margin: '0 auto' }}>
              You set everything up here. Karuna connects to their WhatsApp number — they don't create an account, download anything, or change how they use their phone.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '1rem' }}>
            {[
              {
                n: '1', icon: '➕',
                title: 'Create a Care Circle',
                body: "Enter your parent's name and their WhatsApp number. That's the only thing they need.",
              },
              {
                n: '2', icon: '🔗',
                title: 'Karuna connects to WhatsApp',
                body: 'Karuna links to their number via WhatsApp Business. No app download. No sign-up on their end.',
              },
              {
                n: '3', icon: '🧩',
                title: 'Turn on modules',
                body: 'Choose which reminders and check-ins to enable. Add medications, upcoming appointments, emergency contacts.',
              },
              {
                n: '4', icon: '✅',
                title: 'Messages start flowing',
                body: 'Karuna messages them. You get alerts when anything needs your attention. Everything is editable anytime.',
              },
            ].map(step => (
              <div key={step.n} style={{
                padding: '1.25rem', background: C.bg, borderRadius: '12px',
                border: `1px solid ${C.border}`,
              }}>
                <div style={{ fontSize: '1.4rem', marginBottom: '0.6rem' }}>{step.icon}</div>
                <div style={{ fontSize: '0.72rem', color: C.primary, fontWeight: 700, marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Step {step.n}
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.88rem', marginBottom: '0.4rem', color: C.text }}>{step.title}</div>
                <div style={{ fontSize: '0.8rem', color: C.muted, lineHeight: 1.55 }}>{step.body}</div>
              </div>
            ))}
          </div>

          <div style={{
            marginTop: '1.5rem', padding: '1rem 1.25rem',
            background: `${C.primary}10`, border: `1px solid ${C.primary}30`,
            borderRadius: '10px', display: 'flex', alignItems: 'flex-start', gap: '12px',
          }}>
            <span style={{ fontSize: '1.2rem', marginTop: '1px' }}>💬</span>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: C.text, marginBottom: '3px' }}>
                No new app. No learning curve. Just WhatsApp.
              </div>
              <div style={{ fontSize: '0.78rem', color: C.muted, lineHeight: 1.5 }}>
                Your parent gets messages from a WhatsApp Business number. They reply like any other chat. That's the whole experience from their side.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive demo */}
      <section style={{ padding: '4rem 1.5rem' }}>
        <div style={{ maxWidth: '900px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <div style={pill}>Interactive demo</div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '1rem 0 0.4rem' }}>
              Configure the agent. Karuna does the rest.
            </h2>
            <p style={{ color: C.muted, fontSize: '0.875rem' }}>
              Click any module to see what it does. Toggle them on/off — this is exactly what setup looks like.
            </p>
          </div>
          <ModulePanel />
        </div>
      </section>

      {/* Final CTA */}
      <section style={{ padding: '4rem 1.5rem', textAlign: 'center', background: C.surface, borderTop: `1px solid ${C.border}` }}>
        <h2 style={{ fontSize: '1.7rem', fontWeight: 700, margin: '0 0 0.75rem' }}>
          Start caring from anywhere
        </h2>
        <p style={{ color: C.muted, marginBottom: '2rem', fontSize: '0.95rem', maxWidth: '400px', margin: '0 auto 2rem' }}>
          Set up takes 5 minutes. Your parent will start receiving messages the same day.
        </p>
        <Link to="/register" style={{ ...ctaBtn, padding: '14px 36px', fontSize: '1rem' }}>
          Get started free →
        </Link>
      </section>

      {/* Footer */}
      <footer style={{ padding: '1.25rem', textAlign: 'center', borderTop: `1px solid ${C.border}`, fontSize: '0.78rem', color: C.faint }}>
        © 2025 Karuna · Family care on WhatsApp ·{' '}
        <Link to="/login" style={{ color: C.muted, textDecoration: 'none' }}>Sign in</Link>
      </footer>
    </div>
  );
}
