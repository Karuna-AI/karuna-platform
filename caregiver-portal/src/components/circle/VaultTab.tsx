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
  canEditAccounts: boolean | undefined;
  canEditDocuments: boolean | undefined;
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

const ACCOUNT_TYPES = [
  { value: 'bank', label: 'Bank Account' },
  { value: 'upi', label: 'UPI / PhonePe / GPay / Paytm' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'insurance', label: 'Insurance Policy' },
  { value: 'investment', label: 'Investment / Mutual Fund' },
  { value: 'pension', label: 'Pension / PPF / EPF' },
  { value: 'other', label: 'Other' },
];

const ACCOUNT_PLACEHOLDERS: Record<string, { institution: string; accountNumber: string }> = {
  bank: { institution: 'e.g. SBI, HDFC', accountNumber: 'Account number' },
  upi: { institution: 'App name (PhonePe, GPay…)', accountNumber: 'UPI ID (e.g. name@upi)' },
  credit_card: { institution: 'e.g. HDFC, ICICI', accountNumber: 'Last 4 digits' },
  insurance: { institution: 'e.g. LIC, Star Health', accountNumber: 'Policy number' },
  investment: { institution: 'e.g. Zerodha, Groww', accountNumber: 'Folio / Account ID' },
  pension: { institution: 'e.g. EPFO', accountNumber: 'UAN / PPF account number' },
  other: { institution: 'Institution name', accountNumber: 'Account / reference number' },
};

const DOCUMENT_TYPES = [
  { value: 'aadhaar', label: 'Aadhaar Card', placeholder: '12-digit number (e.g. 1234 5678 9012)', hasExpiry: false },
  { value: 'pan', label: 'PAN Card', placeholder: '10-character PAN (e.g. ABCDE1234F)', hasExpiry: false },
  { value: 'passport', label: 'Passport', placeholder: 'Passport number (e.g. A1234567)', hasExpiry: true },
  { value: 'voter_id', label: 'Voter ID', placeholder: 'Voter ID number', hasExpiry: false },
  { value: 'driving_license', label: 'Driving License', placeholder: 'DL number (e.g. MH01 20110012345)', hasExpiry: true },
  { value: 'other', label: 'Other Document', placeholder: 'Document number / reference', hasExpiry: false },
];

function AddAccountForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [type, setType] = useState('bank');
  const [institution, setInstitution] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [nominee, setNominee] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const ph = ACCOUNT_PLACEHOLDERS[type] || ACCOUNT_PLACEHOLDERS.other;

  const handleSave = async () => {
    if (!institution.trim()) { setError('Institution / app name is required'); return; }
    setSaving(true); setError('');
    const label = ACCOUNT_TYPES.find((t) => t.value === type)?.label || type;
    const result = await api.addVaultAccount(circleId, {
      name: institution.trim(),
      type,
      institution: institution.trim(),
      accountNumber: accountNumber.trim() || undefined,
      nominee: nominee.trim() || undefined,
    });
    setSaving(false);
    if (result.success) {
      setInstitution(''); setAccountNumber(''); setNominee('');
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
    void label;
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr auto', gap: '0.5rem', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Type</label>
          <select className="form-input" value={type} onChange={(e) => setType(e.target.value)} disabled={saving}>
            {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Institution / App *</label>
          <input className="form-input" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder={ph.institution} disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Number / ID</label>
          <input className="form-input" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder={ph.accountNumber} disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Nominee</label>
          <input className="form-input" value={nominee} onChange={(e) => setNominee(e.target.value)} placeholder="Name (optional)" disabled={saving} />
        </div>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ whiteSpace: 'nowrap' }}>
          {saving ? 'Saving…' : 'Add'}
        </button>
      </div>
    </div>
  );
}

function AddDocumentForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [type, setType] = useState('aadhaar');
  const [description, setDescription] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const docType = DOCUMENT_TYPES.find((d) => d.value === type) || DOCUMENT_TYPES[0];

  const handleSave = async () => {
    if (!description.trim()) { setError('Document number / reference is required'); return; }
    setSaving(true); setError('');
    const result = await api.addVaultDocument(circleId, {
      title: docType.label,
      type,
      description: description.trim(),
      expiryDate: expiryDate || undefined,
      isSensitive: true,
    });
    setSaving(false);
    if (result.success) {
      setDescription(''); setExpiryDate('');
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
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Document type</label>
          <select className="form-input" value={type} onChange={(e) => { setType(e.target.value); setDescription(''); setExpiryDate(''); }} disabled={saving}>
            {DOCUMENT_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Number / Reference *</label>
          <input className="form-input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={docType.placeholder} disabled={saving} />
        </div>
        {docType.hasExpiry ? (
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Expiry date</label>
            <input className="form-input" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} disabled={saving} />
          </div>
        ) : <div />}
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
  canEditAccounts,
  canEditDocuments,
  onRefresh,
}: VaultTabProps) {
  const [showAddMed, setShowAddMed] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [showAddDocument, setShowAddDocument] = useState(false);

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

          {/* Identity Documents */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="card-title" style={{ margin: 0 }}>Identity Documents</h3>
                <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>Aadhaar, PAN, Passport, Voter ID, Driving License</p>
              </div>
              {canEditDocuments && (
                <button className="btn btn-sm btn-secondary" onClick={() => setShowAddDocument((v) => !v)}>
                  {showAddDocument ? 'Cancel' : '+ Add document'}
                </button>
              )}
            </div>
            {showAddDocument && canEditDocuments && (
              <AddDocumentForm circleId={circleId} onSaved={() => { setShowAddDocument(false); onRefresh(); }} />
            )}
            {(vaultData.documents ?? []).length === 0 ? (
              <p className="text-muted" style={{ marginTop: showAddDocument ? '1rem' : 0 }}>No documents recorded</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {(vaultData.documents ?? []).map((doc) => {
                  const docLabel = DOCUMENT_TYPES.find((d) => d.value === doc.type)?.label || doc.type;
                  return (
                    <div key={doc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                      <div>
                        <strong>{doc.title || docLabel}</strong>
                        <span className="text-muted" style={{ marginLeft: '0.5rem', fontSize: '0.875rem' }}>({docLabel})</span>
                      </div>
                      <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                        <span style={{ fontFamily: 'monospace' }}>{maskSensitive(doc.description)}</span>
                        {doc.expiryDate && <span className="text-muted" style={{ fontSize: '0.8rem' }}>Expires {formatDate(doc.expiryDate)}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Financial Accounts & Apps */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="card-title" style={{ margin: 0 }}>Financial Accounts & Apps</h3>
                <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>Bank accounts, UPI apps, insurance, investments</p>
              </div>
              {canEditAccounts && (
                <button className="btn btn-sm btn-secondary" onClick={() => setShowAddAccount((v) => !v)}>
                  {showAddAccount ? 'Cancel' : '+ Add account'}
                </button>
              )}
            </div>
            {showAddAccount && canEditAccounts && (
              <AddAccountForm circleId={circleId} onSaved={() => { setShowAddAccount(false); onRefresh(); }} />
            )}
            {(vaultData.accounts ?? []).length === 0 ? (
              <p className="text-muted" style={{ marginTop: showAddAccount ? '1rem' : 0 }}>No accounts recorded</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {(vaultData.accounts ?? []).map((account) => {
                  const typeLabel = ACCOUNT_TYPES.find((t) => t.value === account.type)?.label || account.type;
                  return (
                    <div key={account.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                      <div>
                        <strong>{account.institution || account.name}</strong>
                        <span className="badge badge-secondary" style={{ marginLeft: '0.5rem', fontSize: '0.75rem' }}>{typeLabel}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                        {account.accountNumber && <span style={{ fontFamily: 'monospace' }}>{maskSensitive(account.accountNumber)}</span>}
                        {account.nominee && <span className="text-muted" style={{ fontSize: '0.8rem' }}>Nominee: {account.nominee}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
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
