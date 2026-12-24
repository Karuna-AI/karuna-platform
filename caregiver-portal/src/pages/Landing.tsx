import { useState } from 'react';
import { Link } from 'react-router-dom';

// Uses portal CSS variables so the landing matches the app's light theme.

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

const STATUS_CONFIG: Record<ModuleStatus, { color: string; label: string }> = {
  active: { color: '#4CAF50', label: 'Active' },
  idle:   { color: '#FF9800', label: 'Scheduled' },
  setup:  { color: '#999',    label: 'Not set up' },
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
      boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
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
      width: '240px',
      background: '#ece5dd',
      borderRadius: '24px',
      border: '5px solid #E0E0E0',
      boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      <div style={{ background: '#128c7e', padding: '7px 12px 5px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#4A90A4', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}>
          👵
        </div>
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#fff' }}>Aai</div>
          <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.8)' }}>via Karuna</div>
        </div>
      </div>
      <div style={{ padding: '10px 8px', minHeight: '100px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
        <WhatsAppBubble text={message} />
      </div>
      <div style={{ background: '#f0f0f0', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <div style={{ flex: 1, background: '#fff', borderRadius: '20px', padding: '4px 10px', fontSize: '0.7rem', color: '#aaa' }}>
          Reply…
        </div>
        <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: '#128c7e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px' }}>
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
      const next: ModuleStatus = m.status === 'active' ? 'idle' : m.status === 'idle' ? 'active' : 'active';
      return { ...m, status: next };
    }));
  };

  return (
    <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap', justifyContent: 'center' }}>
      {/* Module sidebar */}
      <div className="card" style={{ width: '260px', padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px 8px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
            Agent modules
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '1px' }}>Aai's Care Circle</div>
        </div>
        {modules.map(m => {
          const cfg = STATUS_CONFIG[m.status];
          const isSelected = m.id === selectedId;
          return (
            <div
              key={m.id}
              onClick={() => setSelectedId(m.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: '9px',
                padding: '9px 14px',
                cursor: 'pointer',
                background: isSelected ? 'var(--bg-secondary)' : 'var(--bg-primary)',
                borderLeft: isSelected ? '3px solid var(--primary)' : '3px solid transparent',
                transition: 'background 0.12s',
              }}
            >
              <span style={{ fontSize: '17px', flexShrink: 0 }}>{m.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: isSelected ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {m.label}
                </div>
                <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', marginTop: '1px' }}>{m.lastEvent}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: cfg.color }} />
                {m.status !== 'setup' ? (
                  <button
                    onClick={(e) => toggleModule(m.id, e)}
                    style={{
                      width: '26px', height: '14px', borderRadius: '7px',
                      background: m.status === 'active' ? 'var(--primary)' : 'var(--border)',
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
                  <span style={{ fontSize: '0.62rem', color: 'var(--warning)', background: 'rgba(255,152,0,0.1)', borderRadius: '4px', padding: '1px 5px' }}>Set up</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail + phone */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '300px', flex: 1 }}>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <span style={{ fontSize: '22px' }}>{selectedModule.icon}</span>
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{selectedModule.label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                <div style={{ width: '5px', height: '5px', borderRadius: '50%', background: STATUS_CONFIG[selectedModule.status].color }} />
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{STATUS_CONFIG[selectedModule.status].label}</span>
              </div>
            </div>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            {selectedModule.detail}
          </p>
        </div>
        <PhoneFrame message={selectedModule.exampleMessage} />
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="page" style={{ background: 'var(--bg-secondary)' }}>

      {/* Nav */}
      <nav className="nav">
        <div className="nav-inner">
          <span className="nav-brand" style={{ color: 'var(--primary)' }}>Karuna</span>
          <div className="nav-links">
            <Link to="/login" className="nav-link">Sign in</Link>
            <Link to="/register" className="btn btn-primary btn-sm">Get started →</Link>
          </div>
        </div>
      </nav>

      <main style={{ flex: 1 }}>

        {/* Hero */}
        <section style={{ textAlign: 'center', padding: '4rem 1.5rem 2.5rem', background: 'var(--bg-primary)', borderBottom: '1px solid var(--border)' }}>
          <span className="badge badge-secondary" style={{ marginBottom: '1rem', display: 'inline-block', fontSize: '0.75rem', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            WhatsApp-first family care
          </span>
          <h1 style={{ fontSize: 'clamp(1.8rem, 4.5vw, 3rem)', fontWeight: 800, lineHeight: 1.15, margin: '0.75rem 0 1rem', letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Your parents deserve care.<br />
            <span style={{ color: 'var(--primary)' }}>You can't always be there.</span>
          </h1>
          <p style={{ fontSize: '1rem', color: 'var(--text-secondary)', maxWidth: '480px', margin: '0 auto 2rem', lineHeight: 1.65 }}>
            Karuna is a care agent that runs on WhatsApp — sending medicine reminders, daily check-ins, and health prompts to your parents.
            You set it up. They just reply.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/register" className="btn btn-primary">Set up Karuna for your parents</Link>
            <a href="#how-it-works" className="btn btn-secondary">See how it works</a>
          </div>
        </section>

        {/* Videos */}
        <section style={{ padding: '2.5rem 1.5rem', background: 'var(--bg-primary)', borderBottom: '1px solid var(--border)' }}>
          <div style={{ maxWidth: '760px', margin: '0 auto', textAlign: 'center' }}>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 0.4rem', color: 'var(--text-primary)' }}>
              See it in 60 seconds
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.75rem' }}>
              Your parent never downloads anything. You set it up for them.
            </p>
            <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
              {[
                { id: 'Q6p8bFm4Wmo', label: 'Set it up for them' },
                { id: 'cyY7EFLsRRQ', label: 'No new apps needed' },
              ].map(v => (
                <div key={v.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <div style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border)', boxShadow: '0 2px 8px var(--shadow)', lineHeight: 0 }}>
                    <iframe
                      width="315" height="560"
                      src={`https://www.youtube.com/embed/${v.id}`}
                      title={v.label}
                      frameBorder="0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      style={{ display: 'block' }}
                    />
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{v.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How the agent connects */}
        <section id="how-it-works" style={{ padding: '3rem 1.5rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}>
          <div style={{ maxWidth: '760px', margin: '0 auto' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 0.5rem', color: 'var(--text-primary)' }}>
                Your parent just needs WhatsApp. That's it.
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: '460px', margin: '0 auto' }}>
                You set everything up here. Karuna connects to their WhatsApp number — they don't create an account, download anything, or change how they use their phone.
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '1rem' }}>
              {[
                { n: '1', icon: '➕', title: 'Create a Care Circle', body: "Enter your parent's name and their WhatsApp number. That's the only thing they need." },
                { n: '2', icon: '🔗', title: 'Karuna connects to WhatsApp', body: 'Karuna links to their number via WhatsApp Business. No app download. No sign-up on their end.' },
                { n: '3', icon: '🧩', title: 'Turn on modules', body: 'Choose which reminders and check-ins to enable. Add medications, upcoming appointments, emergency contacts.' },
                { n: '4', icon: '✅', title: 'Messages start flowing', body: 'Karuna messages them. You get alerts when anything needs your attention. Everything is editable anytime.' },
              ].map(step => (
                <div key={step.n} className="card">
                  <div style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>{step.icon}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 700, marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Step {step.n}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.3rem' }}>{step.title}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>{step.body}</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: '1.5rem', padding: '1rem 1.25rem', background: 'var(--bg-primary)', border: '1px solid var(--border)', borderLeft: '4px solid var(--primary)', borderRadius: '8px', display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <span style={{ fontSize: '1.1rem', marginTop: '1px' }}>💬</span>
              <div>
                <div style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: '3px' }}>No new app. No learning curve. Just WhatsApp.</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Your parent gets messages from a WhatsApp Business number. They reply like any other chat. That's the whole experience from their side.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive demo */}
        <section style={{ padding: '3rem 1.5rem', background: 'var(--bg-primary)', borderBottom: '1px solid var(--border)' }}>
          <div style={{ maxWidth: '900px', margin: '0 auto' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 700, margin: '0 0 0.4rem', color: 'var(--text-primary)' }}>
                Configure the agent. Karuna does the rest.
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                Click any module to see what it does. Toggle them on/off — this is exactly what setup looks like.
              </p>
            </div>
            <ModulePanel />
          </div>
        </section>

        {/* CTA */}
        <section style={{ padding: '3.5rem 1.5rem', textAlign: 'center', background: 'var(--bg-secondary)' }}>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 700, margin: '0 0 0.75rem', color: 'var(--text-primary)' }}>
            Start caring from anywhere
          </h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', fontSize: '0.95rem' }}>
            Set up takes 5 minutes. Your parent will start receiving messages the same day.
          </p>
          <Link to="/register" className="btn btn-primary" style={{ padding: '12px 32px', fontSize: '1rem' }}>
            Get started free →
          </Link>
        </section>

      </main>

      <footer style={{ padding: '1.25rem', textAlign: 'center', borderTop: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        © 2025 Karuna · Family care on WhatsApp ·{' '}
        <Link to="/login" style={{ color: 'var(--text-secondary)' }}>Sign in</Link>
      </footer>
    </div>
  );
}
