import { useState } from 'react';
import type { SyncData } from '../../types';
import api from '../../services/api';
import { formatDate } from './utils';

interface VaultTabProps {
  circleId: string;
  vaultData: SyncData | null;
  isVaultLoading: boolean;
  canViewVault: boolean | undefined;
  canViewSensitive: boolean | undefined;
  canEditMedications: boolean | undefined;
  canEditContacts: boolean | undefined;
  onRefresh: () => void;
}

function AddMedicationForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [timing, setTiming] = useState('morning');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim()) { setError('Medication name is required'); return; }
    setSaving(true);
    setError('');
    const result = await api.addVaultMedication(circleId, {
      name: name.trim(),
      dosage: dosage.trim() || undefined,
      frequency: 'daily',
      timing: [timing],
    });
    setSaving(false);
    if (result.success) {
      setName(''); setDosage(''); setTiming('morning');
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: '0.5rem', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Medicine name *</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Metformin" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Dosage</label>
          <input className="form-input" value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="e.g. 500mg" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Timing</label>
          <select className="form-input" value={timing} onChange={(e) => setTiming(e.target.value)} disabled={saving}>
            <option value="morning">Morning</option>
            <option value="afternoon">Afternoon</option>
            <option value="evening">Evening</option>
            <option value="night">Night</option>
          </select>
        </div>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
          {saving ? 'Saving…' : 'Add'}
        </button>
      </div>
    </div>
  );
}

function AddContactForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim()) { setError('Name is required'); return; }
    setSaving(true);
    setError('');
    const result = await api.addVaultContact(circleId, {
      name: name.trim(),
      relationship: relationship.trim() || undefined,
      phone: phone.trim() || undefined,
      isPrimary: true,
    });
    setSaving(false);
    if (result.success) {
      setName(''); setRelationship(''); setPhone('');
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: '0.5rem', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Name *</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Relationship</label>
          <input className="form-input" value={relationship} onChange={(e) => setRelationship(e.target.value)} placeholder="e.g. Daughter" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Phone</label>
          <input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. +91 98765 43210" disabled={saving} />
        </div>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
          {saving ? 'Saving…' : 'Add'}
        </button>
      </div>
    </div>
  );
}

export function VaultTab({
  circleId,
  vaultData,
  isVaultLoading,
  canViewVault,
  canViewSensitive,
  canEditMedications,
  canEditContacts,
  onRefresh,
}: VaultTabProps) {
  const [showAddMed, setShowAddMed] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);

  const maskSensitive = (value: string | undefined) => {
    if (!value) return '-';
    if (canViewSensitive) return value;
    return '••••' + value.slice(-4);
  };

  return (
    <>
      {canViewVault && (
        <div>
          {isVaultLoading ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}>
              <div className="spinner" />
              <p style={{ marginTop: '0.5rem', color: 'var(--text-muted)' }}>Loading vault data…</p>
            </div>
          ) : vaultData ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Medications */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 className="card-title" style={{ margin: 0 }}>Medications</h3>
              {canEditMedications && (
                <button className="btn btn-sm btn-secondary" onClick={() => setShowAddMed((v) => !v)}>
                  {showAddMed ? 'Cancel' : '+ Add medication'}
                </button>
              )}
            </div>
            {showAddMed && canEditMedications && (
              <AddMedicationForm circleId={circleId} onSaved={() => { setShowAddMed(false); onRefresh(); }} />
            )}
            {vaultData.medications.length === 0 ? (
              <p className="text-muted" style={{ marginTop: showAddMed ? '1rem' : 0 }}>No medications recorded</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Dosage</th>
                    <th>Frequency</th>
                    <th>Timing</th>
                  </tr>
                </thead>
                <tbody>
                  {vaultData.medications.map((med) => (
                    <tr key={med.id}>
                      <td><strong>{med.name}</strong></td>
                      <td>{med.dosage || '-'}</td>
                      <td>{med.frequency || '-'}</td>
                      <td>{med.timing?.join(', ') || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Doctors */}
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '1rem' }}>Doctors</h3>
            {vaultData.doctors.length === 0 ? (
              <p className="text-muted">No doctors recorded</p>
            ) : (
              <div className="grid grid-2">
                {vaultData.doctors.map((doc) => (
                  <div key={doc.id} style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                    <h4>{doc.name}</h4>
                    <p className="text-muted">{doc.specialty}</p>
                    {doc.hospital && <p>{doc.hospital}</p>}
                    {doc.phone && <p>Phone: {doc.phone}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Appointments */}
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '1rem' }}>Upcoming Appointments</h3>
            {vaultData.appointments.filter((a) => a.status === 'scheduled').length === 0 ? (
              <p className="text-muted">No upcoming appointments</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Doctor</th>
                    <th>Purpose</th>
                    <th>Location</th>
                  </tr>
                </thead>
                <tbody>
                  {vaultData.appointments
                    .filter((a) => a.status === 'scheduled')
                    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                    .map((apt) => (
                      <tr key={apt.id}>
                        <td>{formatDate(apt.date)}</td>
                        <td>{apt.time}</td>
                        <td>{apt.doctorName}</td>
                        <td>{apt.purpose}</td>
                        <td>{apt.location || '-'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Emergency Contacts */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 className="card-title" style={{ margin: 0 }}>Emergency Contacts</h3>
              {canEditContacts && (
                <button className="btn btn-sm btn-secondary" onClick={() => setShowAddContact((v) => !v)}>
                  {showAddContact ? 'Cancel' : '+ Add contact'}
                </button>
              )}
            </div>
            {showAddContact && canEditContacts && (
              <AddContactForm circleId={circleId} onSaved={() => { setShowAddContact(false); onRefresh(); }} />
            )}
            {vaultData.contacts.filter((c) => c.isEmergency).length === 0 ? (
              <p className="text-muted" style={{ marginTop: showAddContact ? '1rem' : 0 }}>No emergency contacts recorded</p>
            ) : (
              <div className="grid grid-3">
                {vaultData.contacts
                  .filter((c) => c.isEmergency)
                  .map((contact) => (
                    <div key={contact.id} style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                      <h4>{contact.name}</h4>
                      <p className="text-muted">{contact.relationship}</p>
                      {contact.phone && <p>Phone: {contact.phone}</p>}
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Accounts (only if can view sensitive) */}
          {canViewSensitive && (
            <div className="card">
              <h3 className="card-title" style={{ marginBottom: '1rem' }}>Accounts</h3>
              {vaultData.accounts.length === 0 ? (
                <p className="text-muted">No accounts recorded</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Account Number</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vaultData.accounts.map((account) => (
                      <tr key={account.id}>
                        <td><strong>{account.name}</strong></td>
                        <td>{account.type}</td>
                        <td>{maskSensitive(account.accountNumber)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
          ) : (
            <div className="card">
              <div className="empty-state">
                <p className="text-muted">No vault data available</p>
              </div>
            </div>
          )}
        </div>
      )}

      {!canViewVault && (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">🔒</div>
            <h3 className="empty-state-title">Access Restricted</h3>
            <p className="text-muted">You don't have permission to view vault data</p>
          </div>
        </div>
      )}
    </>
  );
}
