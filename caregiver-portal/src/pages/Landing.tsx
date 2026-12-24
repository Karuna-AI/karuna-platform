import { useState } from 'react';
import { Link } from 'react-router-dom';

// ─── Module demo data ────────────────────────────────────────────────────────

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
    detail: 'Karuna messages your parent at the right time each day — morning, afternoon, evening or night — and waits for their reply.',
    exampleMessage: 'Good morning Aai 🌅 Time for your Metformin (500mg). Reply YES when done or SKIP if you need to skip. — Karuna',
  },
  {
    id: 'checkin',
    icon: '🌅',
    label: 'Morning check-in',
    status: 'active',
    lastEvent: 'Replied 7:44 am',
    detail: 'A warm daily check-in message. Karuna asks how they\'re feeling and flags it for you if they don\'t respond.',
    exampleMessage: 'Good morning Aai 😊 How are you feeling today? Reply 1 for Good, 2 for OK, 3 for Not great. — Karuna',
  },
  {
    id: 'appointments',
    icon: '📅',
    label: 'Appointment reminders',
    status: 'idle',
    lastEvent: 'Next: Jan 3',
    detail: 'Karuna reminds your parent 24 hours and 2 hours before each appointment — no calendar apps needed.',
    exampleMessage: 'Reminder Aai: Cardiology appointment tomorrow at 11am, Apollo Hospital. Need anything before you go? — Karuna',
  },
  {
    id: 'alerts',
    icon: '🚨',
    label: 'Caregiver alerts',
    status: 'active',
    lastEvent: 'Quiet today',
    detail: 'If your parent misses a medicine or doesn\'t respond to a check-in, Karuna alerts you immediately on WhatsApp.',
    exampleMessage: '⚠️ Aai hasn\'t responded to her 2pm medicine reminder (Aspirin). Last seen: 1:30pm. Tap to view — Karuna',
  },
  {
    id: 'health',
    icon: '📊',
    label: 'Health log prompts',
    status: 'idle',
    lastEvent: 'No data yet',
    detail: 'Ask your parent to log their BP, blood sugar or weight via WhatsApp. Karuna organises the readings for you.',
    exampleMessage: 'Aai, can you check your BP today? Reply with the reading (e.g. 128/82) and we\'ll track it for you. — Karuna',
  },
  {
    id: 'emergency',
    icon: '🆘',
    label: 'Emergency contacts',
    status: 'setup',
    lastEvent: 'Not configured',
    detail: 'If Karuna detects an emergency pattern, it alerts your designated contacts immediately.',
    exampleMessage: '🆘 Emergency alert: Aai hasn\'t responded in 4+ hours and missed 2 medicine doses. Emergency contact Priya has been notified. — Karuna',
  },
];

const STATUS_DOT: Record<ModuleStatus, { color: string; label: string }> = {
  active: { color: '#22c55e', label: 'Active' },
  idle:   { color: '#f59e0b', label: 'Scheduled' },
  setup:  { color: '#6b7280', label: 'Not set up' },
};

// ─── Fake WhatsApp preview ───────────────────────────────────────────────────

function WhatsAppBubble({ text }: { text: string }) {
  return (
    <div style={{
      background: '#dcf8c6',
      borderRadius: '12px 12px 2px 12px',
      padding: '10px 14px',
      maxWidth: '280px',
      fontSize: '0.82rem',
      lineHeight: 1.5,
      color: '#111',
      boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
      marginLeft: 'auto',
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
      width: '300px',
      background: '#ece5dd',
      borderRadius: '32px',
      border: '8px solid #1a1a2e',
      boxShadow: '0 20px 60px rgba(0,0,0,0.3), inset 0 0 0 1px rgba(255,255,255,0.1)',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      {/* Status bar */}
      <div style={{ background: '#128c7e', padding: '8px 16px 6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#25d366', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
          👵
        </div>
        <div>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#fff' }}>Aai</div>
          <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.75)' }}>via Karuna</div>
        </div>
      </div>
      {/* Chat area */}
      <div style={{ padding: '12px 10px', minHeight: '120px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
        <WhatsAppBubble text={message} />
      </div>
      {/* Input bar */}
      <div style={{ background: '#f0f0f0', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ flex: 1, background: '#fff', borderRadius: '20px', padding: '6px 12px', fontSize: '0.75rem', color: '#aaa' }}>
          Reply…
        </div>
        <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#128c7e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
          🎤
        </div>
      </div>
    </div>
  );
}

// ─── Interactive module panel ─────────────────────────────────────────────────

function ModulePanel() {
  const [modules, setModules] = useState<Module[]>(INITIAL_MODULES);
  const [selected, setSelected] = useState<Module>(INITIAL_MODULES[0]);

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

  const selectedModule = modules.find(m => m.id === selected.id) || modules[0];

  return (
    <div style={{ display: 'flex', gap: '24px', alignItems: 'flex-start', flexWrap: 'wrap', justifyContent: 'center' }}>
      {/* Module list */}
      <div style={{
        background: '#12141f',
        borderRadius: '16px',
        border: '1px solid #1e2235',
        width: '280px',
        overflow: 'hidden',
        boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
      }}>
        <div style={{ padding: '12px 16px 10px', borderBottom: '1px solid #1e2235' }}>
          <div style={{ fontSize: '0.72rem', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
            Agent modules
          </div>
          <div style={{ fontSize: '0.75rem', color: '#4b5563', marginTop: '2px' }}>Aai's Care Circle</div>
        </div>
        {modules.map(m => {
          const dot = STATUS_DOT[m.status];
          const isSelected = selectedModule.id === m.id;
          return (
            <div
              key={m.id}
              onClick={() => setSelected(m)}
              style={{
                display: 'flex', alignItems: 'center', gap: '10px',
                padding: '10px 16px',
                cursor: 'pointer',
                background: isSelected ? '#1a1d2e' : 'transparent',
                borderLeft: isSelected ? '3px solid #25d366' : '3px solid transparent',
                transition: 'background 0.15s',
              }}
            >
              <span style={{ fontSize: '18px', flexShrink: 0 }}>{m.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.82rem', color: '#d1d5db', fontWeight: isSelected ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {m.label}
                </div>
                <div style={{ fontSize: '0.68rem', color: '#4b5563', marginTop: '1px' }}>{m.lastEvent}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: dot.color }} title={dot.label} />
                {m.status !== 'setup' && (
                  <button
                    onClick={(e) => toggleModule(m.id, e)}
                    style={{
                      width: '28px', height: '16px', borderRadius: '8px',
                      background: m.status === 'active' ? '#25d366' : '#374151',
                      border: 'none', cursor: 'pointer', position: 'relative',
                      transition: 'background 0.2s', flexShrink: 0,
                    }}
                    title={m.status === 'active' ? 'Pause' : 'Activate'}
                  >
                    <div style={{
                      position: 'absolute', top: '2px',
                      left: m.status === 'active' ? '14px' : '2px',
                      width: '12px', height: '12px', borderRadius: '50%',
                      background: '#fff', transition: 'left 0.2s',
                    }} />
                  </button>
                )}
                {m.status === 'setup' && (
                  <span style={{ fontSize: '0.65rem', color: '#f59e0b', background: 'rgba(245,158,11,0.1)', borderRadius: '4px', padding: '1px 5px' }}>Set up</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail + phone preview */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '340px', flex: 1 }}>
        {/* Detail card */}
        <div style={{
          background: '#12141f', borderRadius: '16px', border: '1px solid #1e2235',
          padding: '20px', boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <span style={{ fontSize: '24px' }}>{selectedModule.icon}</span>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#e8eaf0' }}>{selectedModule.label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: STATUS_DOT[selectedModule.status].color }} />
                <span style={{ fontSize: '0.72rem', color: '#6b7280' }}>{STATUS_DOT[selectedModule.status].label}</span>
              </div>
            </div>
          </div>
          <p style={{ fontSize: '0.82rem', color: '#9ca3af', lineHeight: 1.6, margin: 0 }}>
            {selectedModule.detail}
          </p>
        </div>

        {/* Phone with example message */}
        <PhoneFrame message={selectedModule.exampleMessage} />
      </div>
    </div>
  );
}

// ─── Main landing page ────────────────────────────────────────────────────────

export default function Landing() {
  return (
    <div style={{ minHeight: '100vh', background: '#0a0c14', color: '#e8eaf0', fontFamily: 'system-ui, -apple-system, sans-serif' }}>

      {/* Nav */}
      <nav style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 2rem', height: '60px',
        borderBottom: '1px solid #1e2235',
        position: 'sticky', top: 0, background: 'rgba(10,12,20,0.95)',
        backdropFilter: 'blur(12px)', zIndex: 100,
      }}>
        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#25d366', letterSpacing: '-0.02em' }}>
          Karuna
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <Link
            to="/login"
            style={{ fontSize: '0.875rem', color: '#9ca3af', textDecoration: 'none', padding: '6px 14px', borderRadius: '8px' }}
          >
            Sign in
          </Link>
          <Link
            to="/register"
            style={{
              fontSize: '0.875rem', fontWeight: 600, color: '#0a0c14',
              background: '#25d366', textDecoration: 'none',
              padding: '7px 18px', borderRadius: '8px',
              transition: 'opacity 0.15s',
            }}
          >
            Get started →
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section style={{ textAlign: 'center', padding: '5rem 1.5rem 3rem' }}>
        <div style={{
          display: 'inline-block', fontSize: '0.75rem', fontWeight: 600,
          color: '#25d366', background: 'rgba(37,211,102,0.1)',
          borderRadius: '20px', padding: '4px 14px', marginBottom: '1.5rem',
          textTransform: 'uppercase', letterSpacing: '0.08em',
        }}>
          WhatsApp-first family care
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3.5rem)', fontWeight: 800, lineHeight: 1.1, margin: '0 0 1rem', letterSpacing: '-0.03em' }}>
          Your parents deserve care.<br />
          <span style={{ color: '#25d366' }}>You can't always be there.</span>
        </h1>
        <p style={{ fontSize: '1.1rem', color: '#9ca3af', maxWidth: '520px', margin: '0 auto 2.5rem', lineHeight: 1.65 }}>
          Karuna is an AI care agent that runs on WhatsApp — sending medicine reminders, daily check-ins, and health prompts to your parents.
          You stay informed. They stay independent.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link
            to="/register"
            style={{
              display: 'inline-block', padding: '12px 28px', borderRadius: '10px',
              background: '#25d366', color: '#0a0c14', fontWeight: 700,
              fontSize: '0.95rem', textDecoration: 'none',
            }}
          >
            Set up Karuna for your parents
          </Link>
          <a
            href="#how-it-works"
            style={{
              display: 'inline-block', padding: '12px 28px', borderRadius: '10px',
              background: 'transparent', color: '#9ca3af', fontWeight: 500,
              fontSize: '0.95rem', textDecoration: 'none',
              border: '1px solid #2d3148',
            }}
          >
            See how it works
          </a>
        </div>
      </section>

      {/* Interactive demo */}
      <section id="how-it-works" style={{ padding: '3rem 1.5rem 5rem' }}>
        <div style={{ maxWidth: '900px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 700, margin: '0 0 0.5rem' }}>
              Configure the agent. Karuna does the rest.
            </h2>
            <p style={{ color: '#6b7280', fontSize: '0.9rem' }}>
              Click any module to see what it does. Toggle them on and off — this is exactly what setup looks like.
            </p>
          </div>
          <ModulePanel />
        </div>
      </section>

      {/* How it works steps */}
      <section style={{ padding: '3rem 1.5rem', background: '#0d0f1a', borderTop: '1px solid #1e2235', borderBottom: '1px solid #1e2235' }}>
        <div style={{ maxWidth: '760px', margin: '0 auto' }}>
          <h2 style={{ textAlign: 'center', fontSize: '1.4rem', fontWeight: 700, marginBottom: '2.5rem' }}>
            Ready in 5 minutes
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem' }}>
            {[
              { n: '1', title: 'Add your parent', body: "Enter their name and WhatsApp number. That's it." },
              { n: '2', title: 'Choose modules', body: 'Pick which reminders and check-ins to enable. Toggle them anytime.' },
              { n: '3', title: 'Add medications', body: 'List their medicines — Karuna builds the reminder schedule automatically.' },
              { n: '4', title: 'You\'re done', body: 'Karuna starts messaging them. You get alerts when anything needs attention.' },
            ].map(step => (
              <div key={step.n} style={{ padding: '1.25rem', background: '#12141f', borderRadius: '12px', border: '1px solid #1e2235' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'rgba(37,211,102,0.15)', color: '#25d366', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                  {step.n}
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.4rem' }}>{step.title}</div>
                <div style={{ fontSize: '0.82rem', color: '#6b7280', lineHeight: 1.5 }}>{step.body}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ padding: '5rem 1.5rem', textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 700, margin: '0 0 0.75rem' }}>
          Start caring from anywhere
        </h2>
        <p style={{ color: '#6b7280', marginBottom: '2rem', fontSize: '0.95rem' }}>
          Karuna works over WhatsApp — no app to install on your parent's phone.
        </p>
        <Link
          to="/register"
          style={{
            display: 'inline-block', padding: '14px 36px', borderRadius: '10px',
            background: '#25d366', color: '#0a0c14', fontWeight: 700,
            fontSize: '1rem', textDecoration: 'none',
          }}
        >
          Get started free →
        </Link>
      </section>

      {/* Footer */}
      <footer style={{ padding: '1.5rem', textAlign: 'center', borderTop: '1px solid #1e2235', fontSize: '0.8rem', color: '#374151' }}>
        © 2025 Karuna · Family care on WhatsApp ·{' '}
        <Link to="/login" style={{ color: '#4b5563', textDecoration: 'none' }}>Sign in</Link>
      </footer>
    </div>
  );
}
