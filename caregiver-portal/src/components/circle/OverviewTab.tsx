import type { CareCircleMember, SyncData } from '../../types';

interface OverviewTabProps {
  members: CareCircleMember[];
  vaultData: SyncData | null;
}

export function OverviewTab({ members, vaultData }: OverviewTabProps) {
  const meds = vaultData?.medications ?? [];
  const upcoming = (vaultData?.appointments ?? []).filter(a => a.status === 'scheduled');
  const contacts = vaultData?.contacts ?? [];
  const doctors = vaultData?.doctors ?? [];

  const nextAppt = upcoming.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0];
  const emergencyContacts = contacts.filter((c: any) => c.isEmergency);

  const activeMeds = meds.filter(m => !m.endDate || new Date(m.endDate) >= new Date());
  const medsNeedingRefill = meds.filter(m => m.refillDate && new Date(m.refillDate) <= new Date(Date.now() + 7 * 86400000));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* At a glance */}
      <div className="grid grid-4" style={{ gap: '1rem' }}>
        {[
          { icon: '👥', value: members.length, label: 'Care circle members', sub: members.map(m => m.name).join(', ') || '—' },
          { icon: '💊', value: activeMeds.length, label: 'Active medications', sub: medsNeedingRefill.length > 0 ? `${medsNeedingRefill.length} need refill soon` : 'All stocked' },
          { icon: '📅', value: upcoming.length, label: 'Upcoming appointments', sub: nextAppt ? `Next: ${new Date(nextAppt.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : 'None scheduled' },
          { icon: '🏥', value: doctors.length, label: 'Doctors on file', sub: doctors.length > 0 ? doctors.map((d: any) => d.specialty || d.name).slice(0, 2).join(', ') : 'None added yet' },
        ].map(({ icon, value, label, sub }) => (
          <div key={label} className="card" style={{ padding: '1rem' }}>
            <div style={{ fontSize: '1.75rem', marginBottom: '0.4rem' }}>{icon}</div>
            <div style={{ fontSize: '2rem', fontWeight: 700, lineHeight: 1 }}>{value}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{label}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.4rem', fontStyle: sub.includes('refill') || sub.includes('None') ? 'normal' : 'normal' }}>
              {sub}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-2" style={{ gap: '1.5rem' }}>
        {/* Members detail */}
        <div className="card">
          <h3 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>👥 Care Circle</h3>
          {members.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No members yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {members.map(m => (
                <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{
                    width: '36px', height: '36px', borderRadius: '50%',
                    background: 'var(--primary)', color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 700, fontSize: '0.9rem', flexShrink: 0,
                  }}>
                    {m.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>{m.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{m.email} · <span className={`badge badge-${m.role}`}>{m.role}</span></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Emergency contacts */}
        <div className="card">
          <h3 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>🆘 Emergency Contacts</h3>
          {emergencyContacts.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              <p>No emergency contacts added yet.</p>
              <p style={{ marginTop: '0.25rem', fontSize: '0.8rem' }}>Add them in the Vault → Contacts tab.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {emergencyContacts.map((c: any) => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ fontSize: '1.5rem' }}>🆘</span>
                  <div>
                    <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>{c.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {c.relationship && <span>{c.relationship} · </span>}
                      {c.phone && <a href={`tel:${c.phone}`} style={{ color: 'var(--primary)' }}>{c.phone}</a>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming appointments */}
      {upcoming.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>📅 Upcoming Appointments</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {upcoming.slice(0, 5).map((appt: any) => (
              <div key={appt.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', padding: '0.75rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                <div style={{ textAlign: 'center', minWidth: '48px', background: 'var(--primary)', color: '#fff', borderRadius: '8px', padding: '4px 6px' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{new Date(appt.date).getDate()}</div>
                  <div style={{ fontSize: '0.65rem', textTransform: 'uppercase' }}>
                    {new Date(appt.date).toLocaleString('en-IN', { month: 'short' })}
                  </div>
                </div>
                <div>
                  <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>{appt.doctorName}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{appt.purpose}</div>
                  {appt.location && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>📍 {appt.location}</div>}
                </div>
                <div style={{ marginLeft: 'auto', fontSize: '0.8rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                  {appt.time}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Medications needing refill */}
      {medsNeedingRefill.length > 0 && (
        <div className="card" style={{ border: '1px solid var(--warning)' }}>
          <h3 style={{ marginBottom: '1rem', color: 'var(--warning)' }}>⚠️ Refills Due Soon</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {medsNeedingRefill.map(m => (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.875rem' }}>
                <span>💊</span>
                <span style={{ fontWeight: 500 }}>{m.name}</span>
                {m.dosage && <span style={{ color: 'var(--text-muted)' }}>{m.dosage}</span>}
                {m.refillDate && (
                  <span style={{ marginLeft: 'auto', color: 'var(--warning)', fontSize: '0.8rem', flexShrink: 0 }}>
                    Refill by {new Date(m.refillDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
