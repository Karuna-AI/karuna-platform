import { useState, useEffect } from 'react';
import api from '../services/api';
import type { CareCircle } from '../types';

const DRAFT_KEY = 'karuna_wizard_draft';

interface SetupWizardProps {
  onComplete: (circle: CareCircle) => void;
  onCancel: () => void;
}

const LANGUAGES = [
  'Marathi', 'Hindi', 'English', 'Gujarati', 'Bengali',
  'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Punjabi',
];

const STEP_TITLES = [
  'Set up your parent',
  'Add a medicine',
  'Emergency contact',
  'Review & confirm',
];

interface WizardData {
  circleName: string;
  elderlyName: string;
  whatsappNumber: string;
  preferredLanguage: string;
  medicine: { name: string; dosage: string; timing: string };
  contact: { name: string; relationship: string; phone: string; isEmergency: boolean };
}

const DEFAULT: WizardData = {
  circleName: '',
  elderlyName: '',
  whatsappNumber: '',
  preferredLanguage: 'Marathi',
  medicine: { name: '', dosage: '', timing: 'morning' },
  contact: { name: '', relationship: '', phone: '', isEmergency: true },
};

function loadDraft(): { step: number; data: WizardData } {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { step: parsed.step ?? 0, data: { ...DEFAULT, ...parsed.data } };
    }
  } catch { /* ignore */ }
  return { step: 0, data: { ...DEFAULT } };
}

export function SetupWizard({ onComplete, onCancel }: SetupWizardProps) {
  const draft = loadDraft();
  const [step, setStep] = useState(draft.step);
  const [data, setData] = useState<WizardData>(draft.data);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [hasDraft] = useState(() => Boolean(localStorage.getItem(DRAFT_KEY)));

  // Auto-save draft on every change
  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ step, data }));
  }, [step, data]);

  const updateField = <K extends keyof WizardData>(
    key: K,
    value: WizardData[K]
  ) => setData((d) => ({ ...d, [key]: value }));

  const updateMedicine = (field: string, value: string) =>
    setData((d) => ({ ...d, medicine: { ...d.medicine, [field]: value } }));

  const updateContact = (field: string, value: string | boolean) =>
    setData((d) => ({ ...d, contact: { ...d.contact, [field]: value } }));

  const canNext = (): boolean => {
    if (step === 0) return Boolean(data.circleName && data.elderlyName && data.whatsappNumber);
    return true; // steps 1 and 2 are optional
  };

  const handleNext = () => {
    if (step < 3) setStep((s) => s + 1);
  };

  const handleBack = () => {
    if (step > 0) setStep((s) => s - 1);
    setError('');
  };

  const handleSubmit = async () => {
    setError('');
    setIsSubmitting(true);

    const result = await api.createCareCircle({
      name: data.circleName,
      elderlyName: data.elderlyName,
      whatsappNumber: data.whatsappNumber || undefined,
      preferredLanguage: data.preferredLanguage || undefined,
    });

    if (!result.success || !result.data) {
      setError(result.error || 'Failed to create care circle');
      setIsSubmitting(false);
      return;
    }

    const circle = result.data;

    // Best-effort: add first medicine and contact if provided
    if (data.medicine.name && circle.id) {
      await api.addVaultMedication(circle.id, {
        name: data.medicine.name,
        dosage: data.medicine.dosage,
        frequency: 'daily',
        timing: [data.medicine.timing],
      });
    }

    if (data.contact.name && data.contact.phone && circle.id) {
      await api.addVaultContact(circle.id, {
        name: data.contact.name,
        relationship: data.contact.relationship || 'Family',
        phone: data.contact.phone,
        isPrimary: data.contact.isEmergency,
      });
    }

    setIsSubmitting(false);
    localStorage.removeItem(DRAFT_KEY);
    onComplete(circle);
  };

  const totalSteps = STEP_TITLES.length;

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '520px', width: '100%' }}
      >
        {/* Header */}
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{STEP_TITLES[step]}</h2>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Step {step + 1} of {totalSteps}
            </p>
          </div>
          <button className="modal-close" onClick={onCancel}>×</button>
        </div>

        {/* Progress bar */}
        <div style={{ height: '4px', background: 'var(--bg-tertiary)', margin: '0 -1.5rem' }}>
          <div style={{
            height: '4px',
            background: 'var(--primary)',
            width: `${((step + 1) / totalSteps) * 100}%`,
            transition: 'width 0.3s ease',
          }} />
        </div>

        <div style={{ padding: '1.5rem 0 0' }}>
          {hasDraft && step === 0 && data.circleName && (
            <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '0.6rem 0.9rem', marginBottom: '1rem', fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>📂 Draft restored — "{data.circleName}"</span>
              <button
                type="button"
                onClick={() => { setData({ ...DEFAULT }); setStep(0); localStorage.removeItem(DRAFT_KEY); }}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}
              >Start fresh</button>
            </div>
          )}
          {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

          {/* Step 0: Parent basics */}
          {step === 0 && (
            <div>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
                Karuna will send WhatsApp messages to your parent's number for medicine reminders, check-ins, and more.
              </p>
              <div className="form-group">
                <label className="form-label">Circle name</label>
                <input
                  type="text"
                  className="form-input"
                  value={data.circleName}
                  onChange={(e) => updateField('circleName', e.target.value)}
                  placeholder="e.g., Aai's Care Circle"
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label className="form-label">What do you call your parent?</label>
                <input
                  type="text"
                  className="form-input"
                  value={data.elderlyName}
                  onChange={(e) => updateField('elderlyName', e.target.value)}
                  placeholder="e.g., Aai, Baba, Nani, Mom"
                />
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                  Karuna will use this name when messaging them.
                </p>
              </div>
              <div className="form-group">
                <label className="form-label">WhatsApp number</label>
                <input
                  type="tel"
                  className="form-input"
                  value={data.whatsappNumber}
                  onChange={(e) => updateField('whatsappNumber', e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Preferred language</label>
                <select
                  className="form-input"
                  value={data.preferredLanguage}
                  onChange={(e) => updateField('preferredLanguage', e.target.value)}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Step 1: First medicine (optional) */}
          {step === 1 && (
            <div>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
                Add the first medicine and Karuna will remind {data.elderlyName || 'your parent'} to take it via WhatsApp. You can add more later.
              </p>
              <div style={{
                background: 'var(--bg-secondary)',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                marginBottom: '1.25rem',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
              }}>
                💡 You can skip this step and add medicines from the circle's Vault tab.
              </div>
              <div className="form-group">
                <label className="form-label">Medicine name</label>
                <input
                  type="text"
                  className="form-input"
                  value={data.medicine.name}
                  onChange={(e) => updateMedicine('name', e.target.value)}
                  placeholder="e.g., Metformin 500mg"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Dosage</label>
                <input
                  type="text"
                  className="form-input"
                  value={data.medicine.dosage}
                  onChange={(e) => updateMedicine('dosage', e.target.value)}
                  placeholder="e.g., 1 tablet"
                />
              </div>
              <div className="form-group">
                <label className="form-label">When to take it</label>
                <select
                  className="form-input"
                  value={data.medicine.timing}
                  onChange={(e) => updateMedicine('timing', e.target.value)}
                >
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                  <option value="night">Night</option>
                  <option value="morning,evening">Morning and Evening</option>
                  <option value="morning,afternoon,evening">3 times a day</option>
                </select>
              </div>
            </div>
          )}

          {/* Step 2: Emergency contact (optional) */}
          {step === 2 && (
            <div>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
                Add a contact Karuna can alert when {data.elderlyName || 'your parent'} doesn't respond to reminders. You can add more later.
              </p>
              <div style={{
                background: 'var(--bg-secondary)',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                marginBottom: '1.25rem',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
              }}>
                💡 You can skip this step and add contacts from the Vault tab.
              </div>
              <div className="form-group">
                <label className="form-label">Contact name</label>
                <input
                  type="text"
                  className="form-input"
                  value={data.contact.name}
                  onChange={(e) => updateContact('name', e.target.value)}
                  placeholder="e.g., Ravi (son)"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Relationship</label>
                <input
                  type="text"
                  className="form-input"
                  value={data.contact.relationship}
                  onChange={(e) => updateContact('relationship', e.target.value)}
                  placeholder="e.g., Son, Daughter, Spouse"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Phone / WhatsApp</label>
                <input
                  type="tel"
                  className="form-input"
                  value={data.contact.phone}
                  onChange={(e) => updateContact('phone', e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
            </div>
          )}

          {/* Step 3: Review */}
          {step === 3 && (
            <div>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
                Everything looks good? Karuna will send a WhatsApp consent message to {data.elderlyName || 'your parent'} to confirm they want to use the service.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {/* Circle summary */}
                <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Care circle</div>
                  <div style={{ fontWeight: 600 }}>{data.circleName}</div>
                  <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    {data.elderlyName} · {data.whatsappNumber} · {data.preferredLanguage}
                  </div>
                </div>

                {/* Medicine summary */}
                {data.medicine.name && (
                  <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>First medicine</div>
                    <div style={{ fontWeight: 500 }}>
                      💊 {data.medicine.name} {data.medicine.dosage && `· ${data.medicine.dosage}`}
                    </div>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                      {data.medicine.timing.replace(/,/g, ' & ')}
                    </div>
                  </div>
                )}

                {/* Contact summary */}
                {data.contact.name && (
                  <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Emergency contact</div>
                    <div style={{ fontWeight: 500 }}>
                      🆘 {data.contact.name} {data.contact.relationship && `(${data.contact.relationship})`}
                    </div>
                    {data.contact.phone && (
                      <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        {data.contact.phone}
                      </div>
                    )}
                  </div>
                )}

                <div style={{
                  background: '#e3f2fd',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  fontSize: '0.875rem',
                  color: '#1565c0',
                }}>
                  📲 After creating the circle, Karuna will send a consent message to {data.whatsappNumber}. The service starts once your parent replies "Yes".
                </div>
              </div>
            </div>
          )}

          {/* Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={step === 0 ? onCancel : handleBack}
              disabled={isSubmitting}
            >
              {step === 0 ? 'Cancel' : '← Back'}
            </button>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              {step < 3 && step > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleNext}
                  disabled={isSubmitting}
                  style={{ color: 'var(--text-muted)' }}
                >
                  Skip
                </button>
              )}
              {step < 3 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleNext}
                  disabled={!canNext() || isSubmitting}
                >
                  Next →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Creating…' : 'Create circle'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SetupWizard;
