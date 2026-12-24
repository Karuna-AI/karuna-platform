import { useState, useRef } from 'react';
import type { SyncData } from '../../types';
import api from '../../services/api';
import { formatDate } from './utils';
import { VaultAssistant } from './VaultAssistant';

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
  canEditAppointments?: boolean;
  onRefresh: () => void;
}

function daysUntilRefill(refillDate: string | undefined): number | null {
  if (!refillDate) return null;
  const diff = new Date(refillDate).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function AddMedicationForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('once_daily');
  const [timing, setTiming] = useState<string[]>(['morning']);
  const [prescribedBy, setPrescribedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [stockCount, setStockCount] = useState('');
  const [stockUnit, setStockUnit] = useState('tablets');
  const [refillDate, setRefillDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleTiming = (t: string) => {
    setTiming(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  };

  const handleSave = async () => {
    if (!name.trim()) { setError('Medication name is required'); return; }
    setSaving(true);
    setError('');
    const instructionParts = [
      prescribedBy.trim() ? `Prescribed by: ${prescribedBy.trim()}` : '',
      notes.trim(),
    ].filter(Boolean);
    const result = await api.addVaultMedication(circleId, {
      name: name.trim(),
      dosage: dosage.trim() || undefined,
      frequency,
      timing: timing.length > 0 ? timing : ['morning'],
      instructions: instructionParts.join('. ') || undefined,
      stockCount: stockCount ? parseInt(stockCount, 10) : undefined,
      stockUnit: stockUnit || undefined,
      refillDate: refillDate || undefined,
    });
    setSaving(false);
    if (result.success) {
      setName(''); setDosage(''); setFrequency('once_daily'); setTiming(['morning']);
      setPrescribedBy(''); setNotes(''); setStockCount(''); setStockUnit('tablets'); setRefillDate('');
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Medicine name *</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Metformin" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Dosage</label>
          <input className="form-input" value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="e.g. 500mg" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Frequency</label>
          <select className="form-input" value={frequency} onChange={(e) => setFrequency(e.target.value)} disabled={saving}>
            <option value="once_daily">Once daily</option>
            <option value="twice_daily">Twice daily</option>
            <option value="thrice_daily">Three times daily</option>
            <option value="as_needed">As needed (SOS)</option>
            <option value="weekly">Weekly</option>
            <option value="other">Other / custom</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Prescribed by</label>
          <input className="form-input" value={prescribedBy} onChange={(e) => setPrescribedBy(e.target.value)} placeholder="e.g. Dr. Kapoor" disabled={saving} />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>Timing</label>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {['morning', 'afternoon', 'evening', 'night'].map(t => (
              <button key={t} type="button" onClick={() => toggleTiming(t)} disabled={saving} style={{
                padding: '4px 14px', borderRadius: '20px', border: '1px solid',
                borderColor: timing.includes(t) ? 'var(--primary)' : 'var(--border)',
                background: timing.includes(t) ? 'var(--primary)' : 'transparent',
                color: timing.includes(t) ? '#fff' : 'var(--text-muted)',
                fontSize: '0.78rem', cursor: 'pointer', textTransform: 'capitalize',
              }}>{t}</button>
            ))}
          </div>
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Stock count</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input className="form-input" type="number" min="0" value={stockCount} onChange={(e) => setStockCount(e.target.value)} placeholder="e.g. 30" disabled={saving} style={{ flex: 1 }} />
            <select className="form-input" value={stockUnit} onChange={(e) => setStockUnit(e.target.value)} disabled={saving} style={{ width: '110px' }}>
              <option value="tablets">tablets</option>
              <option value="capsules">capsules</option>
              <option value="ml">ml</option>
              <option value="doses">doses</option>
              <option value="strips">strips</option>
            </select>
          </div>
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Next refill date</label>
          <input className="form-input" type="date" value={refillDate} onChange={(e) => setRefillDate(e.target.value)} disabled={saving} />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Notes / instructions</label>
          <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Take after meals, avoid alcohol" disabled={saving} />
        </div>
      </div>
      <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : 'Add Medication'}
        </button>
      </div>
    </div>
  );
}

function AddAppointmentForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [doctorName, setDoctorName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!purpose.trim() || !date) { setError('Purpose and date are required'); return; }
    setSaving(true); setError('');
    const result = await api.addVaultAppointment(circleId, {
      doctorName: doctorName.trim() || undefined,
      purpose: purpose.trim(),
      date,
      time: time || undefined,
      location: location.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setSaving(false);
    if (result.success) {
      setDoctorName(''); setPurpose(''); setDate(''); setTime(''); setLocation(''); setNotes('');
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Purpose / reason *</label>
          <input className="form-input" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Cardiology follow-up" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Doctor name</label>
          <input className="form-input" value={doctorName} onChange={(e) => setDoctorName(e.target.value)} placeholder="e.g. Dr. Kapoor" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Date *</label>
          <input className="form-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Time</label>
          <input className="form-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Location / clinic</label>
          <input className="form-input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Apollo Hospital, Room 302" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Notes</label>
          <input className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Bring last ECG report" disabled={saving} />
        </div>
      </div>
      <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : 'Book Appointment'}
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
      isEmergency: true,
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

function AddDoctorForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [hospital, setHospital] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim()) { setError('Doctor name is required'); return; }
    setSaving(true);
    setError('');
    const result = await api.addVaultDoctor(circleId, {
      name: name.trim(),
      specialty: specialty.trim() || undefined,
      hospital: hospital.trim() || undefined,
      phone: phone.trim() || undefined,
    });
    setSaving(false);
    if (result.success) {
      setName(''); setSpecialty(''); setHospital(''); setPhone('');
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr auto', gap: '0.5rem', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Doctor name *</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dr. Anjali Kapoor" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Specialty</label>
          <input className="form-input" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="e.g. Cardiologist" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Hospital / clinic</label>
          <input className="form-input" value={hospital} onChange={(e) => setHospital(e.target.value)} placeholder="e.g. Apollo Hospital" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Phone</label>
          <input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" disabled={saving} />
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

const INSURANCE_TYPES = [
  { value: 'health_insurance', label: 'Health Insurance' },
  { value: 'life_insurance', label: 'Life Insurance' },
  { value: 'vehicle_insurance', label: 'Vehicle Insurance' },
  { value: 'home_insurance', label: 'Home Insurance' },
  { value: 'senior_citizen', label: 'Senior Citizen Policy' },
];

const INSURANCE_TYPE_KEYS = new Set(INSURANCE_TYPES.map(t => t.value));

function AddInsuranceForm({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [type, setType] = useState('health_insurance');
  const [insurer, setInsurer] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [coverageAmount, setCoverageAmount] = useState('');
  const [renewalDate, setRenewalDate] = useState('');
  const [insurerPhone, setInsurerPhone] = useState('');
  const [beneficiary, setBeneficiary] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!insurer.trim()) { setError('Insurance company name is required'); return; }
    setSaving(true);
    setError('');
    const notesParts = [
      coverageAmount ? `Coverage: ${coverageAmount}` : '',
      renewalDate ? `Renewal: ${renewalDate}` : '',
      insurerPhone ? `Helpline: ${insurerPhone}` : '',
    ].filter(Boolean);
    const result = await api.addVaultAccount(circleId, {
      name: insurer.trim(),
      type,
      institution: insurer.trim(),
      accountNumber: policyNumber.trim() || undefined,
      nominee: beneficiary.trim() || undefined,
      notes: notesParts.join(' | ') || undefined,
    });
    setSaving(false);
    if (result.success) {
      setInsurer(''); setPolicyNumber(''); setCoverageAmount(''); setRenewalDate(''); setInsurerPhone(''); setBeneficiary('');
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Insurance type</label>
          <select className="form-input" value={type} onChange={(e) => setType(e.target.value)} disabled={saving}>
            {INSURANCE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Insurance company *</label>
          <input className="form-input" value={insurer} onChange={(e) => setInsurer(e.target.value)} placeholder="e.g. Star Health, LIC" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Policy number</label>
          <input className="form-input" value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} placeholder="e.g. P/191234/01/2024" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Coverage amount</label>
          <input className="form-input" value={coverageAmount} onChange={(e) => setCoverageAmount(e.target.value)} placeholder="e.g. ₹5 lakhs" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Renewal date</label>
          <input className="form-input" type="date" value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)} disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Insurer helpline</label>
          <input className="form-input" value={insurerPhone} onChange={(e) => setInsurerPhone(e.target.value)} placeholder="e.g. 1800-XXX-XXXX" disabled={saving} />
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Insured / nominee</label>
          <input className="form-input" value={beneficiary} onChange={(e) => setBeneficiary(e.target.value)} placeholder="Name of insured or nominee" disabled={saving} />
        </div>
      </div>
      <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : 'Add Insurance Policy'}
        </button>
      </div>
    </div>
  );
}

function parseLinesIntoAccounts(raw: string) {
  return raw
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .map(line => {
      // Accept tab, comma, pipe, semicolon, or multiple spaces as separators
      const parts = line.split(/[\t,|;]|  +/).map(p => p.trim()).filter(Boolean);
      return { name: parts[0] || '', type: (parts[1] || 'other').toLowerCase(), accountNumber: parts[2] || '' };
    })
    .filter(item => item.name);
}

function ImportFromNotesPanel({ circleId, onSaved }: { circleId: string; onSaved: () => void }) {
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<Array<{ name: string; type: string; accountNumber: string }>>([]);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleParse = () => setParsed(parseLinesIntoAccounts(text));

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      setText(content);
      setParsed(parseLinesIntoAccounts(content));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveAll = async () => {
    setSaving(true);
    for (const item of parsed) {
      await api.addVaultAccount(circleId, {
        name: item.name,
        type: item.type,
        institution: item.name,
        accountNumber: item.accountNumber || undefined,
      });
    }
    setSaving(false);
    setText(''); setParsed([]);
    onSaved();
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
        Paste or upload a list — one account per line:
        <code style={{ fontSize: '0.75rem', marginLeft: '4px' }}>Name, Type, Account Number</code>
      </p>
      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
        Works with iPhone Notes (share → copy), Google Sheets (copy & paste cells), or a CSV file export.
      </p>
      <textarea
        className="form-input"
        value={text}
        onChange={(e) => { setText(e.target.value); setParsed([]); }}
        placeholder={'SBI, bank, 1234567890\nHDFC Credit, credit_card, 4321\nStar Health, health_insurance, P/191234/01'}
        rows={4}
        style={{ width: '100%', marginBottom: '0.5rem', fontFamily: 'monospace', fontSize: '0.8rem', resize: 'vertical' }}
      />
      <input ref={fileRef} type="file" accept=".csv,.txt" style={{ display: 'none' }} onChange={handleFileUpload} />
      {parsed.length > 0 && (
        <div style={{ marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: '6px' }}>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Found {parsed.length} items:</p>
          {parsed.map((item, i) => (
            <div key={i} style={{ fontSize: '0.8rem', padding: '2px 0', color: 'var(--text-secondary)' }}>
              {item.name} ({item.type}){item.accountNumber ? ` — ${item.accountNumber}` : ''}
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
          Upload CSV / .txt
        </button>
        {parsed.length === 0 ? (
          <button className="btn btn-secondary btn-sm" onClick={handleParse} disabled={!text.trim()}>Parse</button>
        ) : (
          <>
            <button className="btn btn-secondary btn-sm" onClick={() => setParsed([])}>Re-parse</button>
            <button className="btn btn-primary btn-sm" onClick={handleSaveAll} disabled={saving}>
              {saving ? 'Saving…' : `Save ${parsed.length} items`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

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
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const docType = DOCUMENT_TYPES.find((d) => d.value === type) || DOCUMENT_TYPES[0];

  const handleSave = async () => {
    if (!description.trim() && !file) { setError('Document number or file is required'); return; }
    setSaving(true); setError('');
    const result = await api.addVaultDocument(circleId, {
      title: docType.label,
      type,
      description: description.trim() || undefined,
      expiryDate: expiryDate || undefined,
      isSensitive: true,
      file: file || undefined,
    });
    setSaving(false);
    if (result.success) {
      setDescription(''); setExpiryDate(''); setFile(null);
      onSaved();
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', marginTop: '1rem' }}>
      {error && <p style={{ color: 'var(--error)', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Document type</label>
          <select className="form-input" value={type} onChange={(e) => { setType(e.target.value); setDescription(''); setExpiryDate(''); }} disabled={saving}>
            {DOCUMENT_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Number / Reference</label>
          <input className="form-input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={docType.placeholder} disabled={saving} />
        </div>
        {docType.hasExpiry ? (
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Expiry date</label>
            <input className="form-input" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} disabled={saving} />
          </div>
        ) : <div />}
        <div />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', flexShrink: 0 }}>
          Attach scan / photo (optional, max 5MB):
        </label>
        <label style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
          padding: '0.3rem 0.75rem', borderRadius: '6px', border: '1px dashed var(--border)',
          cursor: saving ? 'default' : 'pointer', fontSize: '0.8rem', color: 'var(--text-muted)',
          background: 'var(--bg-primary)',
        }}>
          📎 {file ? file.name : 'Choose file'}
          <input type="file" accept="image/*,.pdf" style={{ display: 'none' }} disabled={saving}
            onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        {file && (
          <button type="button" onClick={() => setFile(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}>✕ Remove</button>
        )}
        <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>
          {saving ? 'Saving…' : 'Add Document'}
        </button>
      </div>
    </div>
  );
}

function ContactCard({ contact, circleId, canEdit, onRefresh }: {
  contact: { id: string; name: string; relationship?: string; phone?: string; isEmergency?: boolean };
  circleId: string;
  canEdit: boolean;
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(contact.name);
  const [relationship, setRelationship] = useState(contact.relationship || '');
  const [phone, setPhone] = useState(contact.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim()) { setError('Name is required'); return; }
    setSaving(true); setError('');
    const result = await api.updateVaultContact(circleId, contact.id, {
      name: name.trim(),
      relationship: relationship.trim() || undefined,
      phone: phone.trim() || undefined,
    });
    setSaving(false);
    if (result.success) { setEditing(false); onRefresh(); }
    else setError(result.error || 'Failed to save');
  };

  if (editing) {
    return (
      <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--primary)' }}>
        {error && <p style={{ color: 'var(--error)', fontSize: '0.8rem', marginBottom: '0.5rem' }}>{error}</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div>
            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Name *</label>
            <input className="form-input" value={name} onChange={e => setName(e.target.value)} disabled={saving} />
          </div>
          <div>
            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Relationship</label>
            <input className="form-input" value={relationship} onChange={e => setRelationship(e.target.value)} placeholder="e.g. Daughter" disabled={saving} />
          </div>
          <div>
            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Phone</label>
            <input className="form-input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 98765 43210" disabled={saving} />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            <button className="btn btn-secondary btn-sm" onClick={() => { setEditing(false); setError(''); setName(contact.name); setRelationship(contact.relationship || ''); setPhone(contact.phone || ''); }}>Cancel</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', position: 'relative' }}>
      {canEdit && (
        <div style={{ position: 'absolute', top: '8px', right: '8px', display: 'flex', gap: '4px', alignItems: 'center' }}>
          <button
            onClick={() => setEditing(true)}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem', padding: '2px 6px', borderRadius: '4px' }}
            title="Edit"
          >✎</button>
          <DeleteButton circleId={circleId} table="contacts" itemId={contact.id} onDeleted={onRefresh} />
        </div>
      )}
      <h4 style={{ paddingRight: canEdit ? '64px' : 0 }}>{contact.name}</h4>
      <p className="text-muted">{contact.relationship}</p>
      {contact.phone && <p>Phone: {contact.phone}</p>}
    </div>
  );
}

function DeleteButton({ circleId, table, itemId, onDeleted, disabled }: {
  circleId: string; table: string; itemId: string; onDeleted: () => void; disabled?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!confirming) {
    return (
      <button
        onClick={() => setConfirming(true)}
        disabled={disabled}
        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem', padding: '2px 6px', borderRadius: '4px', flexShrink: 0 }}
        title="Delete"
      >✕</button>
    );
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}>
      <span style={{ color: 'var(--error)', whiteSpace: 'nowrap' }}>Delete?</span>
      <button
        onClick={async () => {
          setDeleting(true);
          await api.deleteVaultItem(circleId, table, itemId);
          onDeleted();
        }}
        disabled={deleting}
        style={{ background: 'var(--error)', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '4px', padding: '2px 8px', fontSize: '0.75rem' }}
      >{deleting ? '…' : 'Yes'}</button>
      <button
        onClick={() => setConfirming(false)}
        style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--text-muted)', cursor: 'pointer', borderRadius: '4px', padding: '2px 8px', fontSize: '0.75rem' }}
      >No</button>
    </span>
  );
}

function printReport(vaultData: SyncData, elderlyName: string) {
  const upcoming = vaultData.appointments
    .filter(a => a.status === 'scheduled')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const html = `<!DOCTYPE html>
<html><head><title>Karuna Care Report — ${elderlyName}</title>
<style>
  body { font-family: Arial, sans-serif; padding: 2rem; color: #111; }
  h1 { font-size: 1.4rem; margin-bottom: 0.25rem; }
  .subtitle { color: #666; font-size: 0.9rem; margin-bottom: 1.5rem; }
  h2 { font-size: 1.1rem; border-bottom: 2px solid #eee; padding-bottom: 0.25rem; margin-top: 1.5rem; }
  table { width: 100%; border-collapse: collapse; margin-top: 0.5rem; font-size: 0.85rem; }
  th, td { text-align: left; padding: 0.4rem 0.5rem; border-bottom: 1px solid #eee; }
  th { background: #f5f5f5; font-weight: 600; }
  .footer { margin-top: 2rem; font-size: 0.75rem; color: #999; }
  @media print { body { padding: 0; } }
</style></head><body>
<h1>Care Report — ${elderlyName}</h1>
<p class="subtitle">Generated ${new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })} via Karuna</p>

<h2>Medications (${vaultData.medications.length})</h2>
${vaultData.medications.length === 0 ? '<p>No medications recorded.</p>' : `
<table>
  <thead><tr><th>Name</th><th>Dosage</th><th>Frequency</th><th>Timing</th><th>Notes</th></tr></thead>
  <tbody>${vaultData.medications.map(m => `
    <tr>
      <td><strong>${m.name}</strong></td>
      <td>${m.dosage || '-'}</td>
      <td>${m.frequency || '-'}</td>
      <td>${m.timing?.join(', ') || '-'}</td>
      <td>${m.notes || '-'}</td>
    </tr>`).join('')}
  </tbody>
</table>`}

<h2>Doctors (${vaultData.doctors.length})</h2>
${vaultData.doctors.length === 0 ? '<p>No doctors recorded.</p>' : `
<table>
  <thead><tr><th>Name</th><th>Specialty</th><th>Hospital</th><th>Phone</th></tr></thead>
  <tbody>${vaultData.doctors.map(d => `
    <tr>
      <td><strong>${d.name}</strong></td>
      <td>${d.specialty || '-'}</td>
      <td>${d.hospital || '-'}</td>
      <td>${d.phone || '-'}</td>
    </tr>`).join('')}
  </tbody>
</table>`}

<h2>Upcoming Appointments (${upcoming.length})</h2>
${upcoming.length === 0 ? '<p>No upcoming appointments.</p>' : `
<table>
  <thead><tr><th>Date</th><th>Time</th><th>Doctor</th><th>Purpose</th><th>Location</th></tr></thead>
  <tbody>${upcoming.map(a => `
    <tr>
      <td>${new Date(a.date).toLocaleDateString('en-IN')}</td>
      <td>${a.time || '-'}</td>
      <td>${a.doctorName || '-'}</td>
      <td>${a.purpose}</td>
      <td>${a.location || '-'}</td>
    </tr>`).join('')}
  </tbody>
</table>`}

<h2>Emergency Contacts (${vaultData.contacts.filter(c => c.isEmergency).length})</h2>
${vaultData.contacts.filter(c => c.isEmergency).length === 0 ? '<p>No emergency contacts recorded.</p>' : `
<table>
  <thead><tr><th>Name</th><th>Relationship</th><th>Phone</th></tr></thead>
  <tbody>${vaultData.contacts.filter(c => c.isEmergency).map(c => `
    <tr>
      <td><strong>${c.name}</strong></td>
      <td>${c.relationship || '-'}</td>
      <td>${c.phone || '-'}</td>
    </tr>`).join('')}
  </tbody>
</table>`}

<div class="footer">Karuna — family care on WhatsApp. This report is for family reference only.</div>
</body></html>`;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 500);
  }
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
  canEditAppointments,
  onRefresh,
}: VaultTabProps) {
  const [showAddMed, setShowAddMed] = useState(false);
  const [showAddAppt, setShowAddAppt] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);
  const [showAddDoctor, setShowAddDoctor] = useState(false);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [showAddInsurance, setShowAddInsurance] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showAddDocument, setShowAddDocument] = useState(false);
  const [apptActionInFlight, setApptActionInFlight] = useState<string | null>(null);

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
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {[1, 2, 3].map(i => (
                <div key={i} className="card">
                  <div className="skeleton-card">
                    <div className="skeleton-line" style={{ width: '30%', height: '18px' }} />
                    <div className="skeleton-line" style={{ width: '80%' }} />
                    <div className="skeleton-line" style={{ width: '60%' }} />
                    <div className="skeleton-line" style={{ width: '70%' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : vaultData ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Smart vault fill + export */}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              className="btn btn-sm btn-secondary"
              onClick={() => printReport(vaultData, '')}
              title="Print / export care report"
            >🖨 Print report</button>
          </div>
          <VaultAssistant circleId={circleId} patientName="" onVaultUpdated={onRefresh} />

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
              <div className="empty-state" style={{ marginTop: showAddMed ? '1rem' : 0 }}>
                <div className="empty-state-icon">💊</div>
                <h4 className="empty-state-title">No medications yet</h4>
                <p className="text-muted">Add medications to track dosage, timing, and refills.</p>
                {canEditMedications && !showAddMed && (
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowAddMed(true)}>+ Add first medication</button>
                )}
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Dosage</th>
                    <th>Frequency</th>
                    <th>Timing</th>
                    <th>Stock / Refill</th>
                    {canEditMedications && <th style={{ width: '60px' }} />}
                  </tr>
                </thead>
                <tbody>
                  {vaultData.medications.map((med) => {
                    const days = daysUntilRefill(med.refillDate);
                    const refillWarning = days !== null && days <= 7;
                    const refillOverdue = days !== null && days < 0;
                    return (
                      <tr key={med.id} style={refillWarning ? { background: refillOverdue ? 'rgba(239,68,68,0.06)' : 'rgba(234,179,8,0.06)' } : undefined}>
                        <td><strong>{med.name}</strong></td>
                        <td>{med.dosage || '-'}</td>
                        <td>{med.frequency || '-'}</td>
                        <td>{med.timing?.join(', ') || '-'}</td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            {med.stockCount != null && (
                              <span style={{ fontSize: '0.8rem' }}>{med.stockCount} {med.stockUnit || 'units'}</span>
                            )}
                            {med.refillDate && (
                              <span style={{ fontSize: '0.75rem', color: refillOverdue ? 'var(--error)' : refillWarning ? '#ca8a04' : 'var(--text-muted)' }}>
                                {refillOverdue ? '⚠ Overdue' : refillWarning ? `⚠ Due in ${days}d` : `Refill ${formatDate(med.refillDate)}`}
                              </span>
                            )}
                            {!med.stockCount && !med.refillDate && <span className="text-muted" style={{ fontSize: '0.8rem' }}>-</span>}
                          </div>
                        </td>
                        {canEditMedications && (
                          <td><DeleteButton circleId={circleId} table="medications" itemId={med.id} onDeleted={onRefresh} /></td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Doctors */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 className="card-title" style={{ margin: 0 }}>Doctors</h3>
              {canEditMedications && (
                <button className="btn btn-sm btn-secondary" onClick={() => setShowAddDoctor((v) => !v)}>
                  {showAddDoctor ? 'Cancel' : '+ Add doctor'}
                </button>
              )}
            </div>
            {showAddDoctor && canEditMedications && (
              <AddDoctorForm circleId={circleId} onSaved={() => { setShowAddDoctor(false); onRefresh(); }} />
            )}
            {vaultData.doctors.length === 0 ? (
              <div className="empty-state" style={{ marginTop: showAddDoctor ? '1rem' : 0 }}>
                <div className="empty-state-icon">🩺</div>
                <h4 className="empty-state-title">No doctors yet</h4>
                <p className="text-muted">Add treating doctors for quick contact during emergencies.</p>
                {canEditMedications && !showAddDoctor && (
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowAddDoctor(true)}>+ Add first doctor</button>
                )}
              </div>
            ) : (
              <div className="grid grid-2">
                {vaultData.doctors.map((doc) => (
                  <div key={doc.id} style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', position: 'relative' }}>
                    {canEditMedications && (
                      <div style={{ position: 'absolute', top: '8px', right: '8px' }}>
                        <DeleteButton circleId={circleId} table="doctors" itemId={doc.id} onDeleted={onRefresh} />
                      </div>
                    )}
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 className="card-title" style={{ margin: 0 }}>Appointments</h3>
              {canEditAppointments && (
                <button className="btn btn-sm btn-secondary" onClick={() => setShowAddAppt((v) => !v)}>
                  {showAddAppt ? 'Cancel' : '+ Book appointment'}
                </button>
              )}
            </div>
            {showAddAppt && canEditAppointments && (
              <AddAppointmentForm circleId={circleId} onSaved={() => { setShowAddAppt(false); onRefresh(); }} />
            )}
            {vaultData.appointments.filter((a) => a.status === 'scheduled').length === 0 ? (
              <div className="empty-state" style={{ marginTop: showAddAppt ? '1rem' : 0 }}>
                <div className="empty-state-icon">📅</div>
                <h4 className="empty-state-title">No upcoming appointments</h4>
                <p className="text-muted">Track doctor visits and follow-ups here.</p>
                {canEditAppointments && !showAddAppt && (
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowAddAppt(true)}>+ Book first appointment</button>
                )}
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Doctor</th>
                    <th>Purpose</th>
                    <th>Location</th>
                    {canEditAppointments && <th style={{ width: '160px' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {vaultData.appointments
                    .filter((a) => a.status === 'scheduled')
                    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                    .map((apt) => (
                      <tr key={apt.id}>
                        <td>{formatDate(apt.date)}</td>
                        <td>{apt.time || '-'}</td>
                        <td>{apt.doctorName || '-'}</td>
                        <td>{apt.purpose}</td>
                        <td>{apt.location || '-'}</td>
                        {canEditAppointments && (
                          <td>
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                              <button
                                className="btn btn-sm"
                                disabled={apptActionInFlight === apt.id}
                                style={{ background: 'var(--success, #16a34a)', color: '#fff', border: 'none', fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer' }}
                                onClick={async () => {
                                  setApptActionInFlight(apt.id);
                                  await api.updateVaultAppointment(circleId, apt.id, { status: 'completed' });
                                  setApptActionInFlight(null);
                                  onRefresh();
                                }}
                              >✓ Done</button>
                              <button
                                className="btn btn-sm"
                                disabled={apptActionInFlight === apt.id}
                                style={{ background: 'var(--error)', color: '#fff', border: 'none', fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer' }}
                                onClick={async () => {
                                  setApptActionInFlight(apt.id);
                                  await api.updateVaultAppointment(circleId, apt.id, { status: 'cancelled' });
                                  setApptActionInFlight(null);
                                  onRefresh();
                                }}
                              >✕ Cancel</button>
                            </div>
                          </td>
                        )}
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
              <div className="empty-state" style={{ marginTop: showAddContact ? '1rem' : 0 }}>
                <div className="empty-state-icon">🚨</div>
                <h4 className="empty-state-title">No emergency contacts</h4>
                <p className="text-muted">Add family members or neighbours to call in an emergency.</p>
                {canEditContacts && !showAddContact && (
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowAddContact(true)}>+ Add first contact</button>
                )}
              </div>
            ) : (
              <div className="grid grid-3">
                {vaultData.contacts
                  .filter((c) => c.isEmergency)
                  .map((contact) => (
                    <ContactCard
                      key={contact.id}
                      contact={contact}
                      circleId={circleId}
                      canEdit={!!canEditContacts}
                      onRefresh={onRefresh}
                    />
                  ))}
              </div>
            )}
          </div>

          {/* Insurance Policies */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="card-title" style={{ margin: 0 }}>Insurance Policies</h3>
                <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>Health, life, vehicle, and home insurance</p>
              </div>
              {canEditAccounts && (
                <button className="btn btn-sm btn-secondary" onClick={() => setShowAddInsurance((v) => !v)}>
                  {showAddInsurance ? 'Cancel' : '+ Add policy'}
                </button>
              )}
            </div>
            {showAddInsurance && canEditAccounts && (
              <AddInsuranceForm circleId={circleId} onSaved={() => { setShowAddInsurance(false); onRefresh(); }} />
            )}
            {(vaultData.accounts ?? []).filter(a => INSURANCE_TYPE_KEYS.has(a.type)).length === 0 ? (
              <div className="empty-state" style={{ marginTop: showAddInsurance ? '1rem' : 0 }}>
                <div className="empty-state-icon">🛡️</div>
                <h4 className="empty-state-title">No insurance policies</h4>
                <p className="text-muted">Record health, life, and other policies for quick access.</p>
                {canEditAccounts && !showAddInsurance && (
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowAddInsurance(true)}>+ Add first policy</button>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {(vaultData.accounts ?? []).filter(a => INSURANCE_TYPE_KEYS.has(a.type)).map((policy) => {
                  const typeLabel = INSURANCE_TYPES.find(t => t.value === policy.type)?.label || policy.type;
                  return (
                    <div key={policy.id} style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div>
                          <strong>{policy.institution || policy.name}</strong>
                          <span className="badge badge-secondary" style={{ marginLeft: '0.5rem', fontSize: '0.75rem' }}>{typeLabel}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          {policy.accountNumber && <span style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>{maskSensitive(policy.accountNumber)}</span>}
                          {canEditAccounts && <DeleteButton circleId={circleId} table="accounts" itemId={policy.id} onDeleted={onRefresh} />}
                        </div>
                      </div>
                      {policy.notes && <p style={{ marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{policy.notes}</p>}
                      {policy.nominee && <p style={{ marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Insured: {policy.nominee}</p>}
                    </div>
                  );
                })}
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
              <div className="empty-state" style={{ marginTop: showAddDocument ? '1rem' : 0 }}>
                <div className="empty-state-icon">🪪</div>
                <h4 className="empty-state-title">No identity documents</h4>
                <p className="text-muted">Store Aadhaar, PAN, passport and other IDs securely.</p>
                {canEditDocuments && !showAddDocument && (
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowAddDocument(true)}>+ Add first document</button>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {(vaultData.documents ?? []).map((doc) => {
                  const docLabel = DOCUMENT_TYPES.find((d) => d.value === doc.type)?.label || doc.type;
                  return (
                    <div key={doc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderRadius: '8px', gap: '0.5rem' }}>
                      <div>
                        <strong>{doc.title || docLabel}</strong>
                        <span className="text-muted" style={{ marginLeft: '0.5rem', fontSize: '0.875rem' }}>({docLabel})</span>
                      </div>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        <span style={{ fontFamily: 'monospace' }}>{maskSensitive(doc.description)}</span>
                        {doc.expiryDate && <span className="text-muted" style={{ fontSize: '0.8rem' }}>Expires {formatDate(doc.expiryDate)}</span>}
                        {canEditDocuments && <DeleteButton circleId={circleId} table="documents" itemId={doc.id} onDeleted={onRefresh} />}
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
                <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>Bank accounts, UPI apps, investments, pensions</p>
              </div>
              {canEditAccounts && (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn btn-sm btn-secondary" onClick={() => { setShowImport((v) => !v); setShowAddAccount(false); }}>
                    {showImport ? 'Cancel import' : '📋 Import'}
                  </button>
                  <button className="btn btn-sm btn-secondary" onClick={() => { setShowAddAccount((v) => !v); setShowImport(false); }}>
                    {showAddAccount ? 'Cancel' : '+ Add account'}
                  </button>
                </div>
              )}
            </div>
            {showImport && canEditAccounts && (
              <ImportFromNotesPanel circleId={circleId} onSaved={() => { setShowImport(false); onRefresh(); }} />
            )}
            {showAddAccount && canEditAccounts && (
              <AddAccountForm circleId={circleId} onSaved={() => { setShowAddAccount(false); onRefresh(); }} />
            )}
            {(vaultData.accounts ?? []).filter(a => !INSURANCE_TYPE_KEYS.has(a.type)).length === 0 ? (
              <div className="empty-state" style={{ marginTop: (showAddAccount || showImport) ? '1rem' : 0 }}>
                <div className="empty-state-icon">🏦</div>
                <h4 className="empty-state-title">No accounts recorded</h4>
                <p className="text-muted">Add bank accounts, UPI apps, and investments for the family record.</p>
                {canEditAccounts && !showAddAccount && !showImport && (
                  <button className="btn btn-secondary btn-sm" style={{ marginTop: '0.75rem' }} onClick={() => setShowAddAccount(true)}>+ Add first account</button>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {(vaultData.accounts ?? []).filter(a => !INSURANCE_TYPE_KEYS.has(a.type)).map((account) => {
                  const typeLabel = ACCOUNT_TYPES.find((t) => t.value === account.type)?.label || account.type;
                  return (
                    <div key={account.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderRadius: '8px', gap: '0.5rem' }}>
                      <div>
                        <strong>{account.institution || account.name}</strong>
                        <span className="badge badge-secondary" style={{ marginLeft: '0.5rem', fontSize: '0.75rem' }}>{typeLabel}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        {account.accountNumber && <span style={{ fontFamily: 'monospace' }}>{maskSensitive(account.accountNumber)}</span>}
                        {account.nominee && <span className="text-muted" style={{ fontSize: '0.8rem' }}>Nominee: {account.nominee}</span>}
                        {canEditAccounts && <DeleteButton circleId={circleId} table="accounts" itemId={account.id} onDeleted={onRefresh} />}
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
