import { useState, useRef, useCallback } from 'react';
import api from '../../services/api';

type Intent =
  | 'add_medication' | 'add_contact' | 'add_doctor'
  | 'add_account' | 'add_document' | 'add_insurance'
  | 'unknown';

interface ExtractedData {
  intent: Intent;
  confidence: number;
  data: Record<string, any>;
  explanation: string;
}

const INTENT_META: Record<Intent, { label: string; emoji: string; apiTable: string }> = {
  add_medication:  { label: 'Add medication',       emoji: '💊', apiTable: 'medications' },
  add_contact:     { label: 'Add contact',           emoji: '📞', apiTable: 'contacts' },
  add_doctor:      { label: 'Add doctor',            emoji: '🩺', apiTable: 'doctors' },
  add_account:     { label: 'Add financial account', emoji: '🏦', apiTable: 'accounts' },
  add_document:    { label: 'Add document',          emoji: '📄', apiTable: 'documents' },
  add_insurance:   { label: 'Add insurance policy',  emoji: '🛡️', apiTable: 'documents' },
  unknown:         { label: 'Unknown',               emoji: '❓', apiTable: '' },
};

function FieldRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
      <label style={{ width: '130px', flexShrink: 0, fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'right' }}>{label}</label>
      <input
        className="form-input"
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{ flex: 1, fontSize: '0.85rem' }}
      />
    </div>
  );
}

function ConfirmationForm({
  extracted,
  onConfirm,
  onDiscard,
  saving,
}: {
  extracted: ExtractedData;
  onConfirm: (data: Record<string, any>) => void;
  onDiscard: () => void;
  saving: boolean;
}) {
  const [fields, setFields] = useState<Record<string, any>>(extracted.data || {});
  const meta = INTENT_META[extracted.intent] || INTENT_META.unknown;

  const setField = (key: string, value: string) =>
    setFields(prev => ({ ...prev, [key]: value }));

  return (
    <div style={{ background: 'var(--bg-secondary)', borderRadius: '10px', padding: '1rem', marginTop: '0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <span style={{ fontSize: '1.2rem' }}>{meta.emoji}</span>
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{meta.label}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {Math.round(extracted.confidence * 100)}% confident · {extracted.explanation}
          </div>
        </div>
      </div>

      <div style={{ maxHeight: '220px', overflowY: 'auto', marginBottom: '0.75rem' }}>
        {Object.entries(fields).map(([k, v]) => (
          <FieldRow key={k} label={k} value={String(v ?? '')} onChange={val => setField(k, val)} />
        ))}
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
        <button className="btn btn-secondary btn-sm" onClick={onDiscard} disabled={saving}>Discard</button>
        <button className="btn btn-primary btn-sm" onClick={() => onConfirm(fields)} disabled={saving}>
          {saving ? 'Adding…' : `Add to vault`}
        </button>
      </div>
    </div>
  );
}

export function VaultAssistant({ circleId, onVaultUpdated }: {
  circleId: string;
  patientName?: string;
  onVaultUpdated?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [image, setImage] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<ExtractedData | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImagePick = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1];
      setImage({ base64, mimeType: file.type, name: file.name });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }, []);

  const handleExtract = async () => {
    if (!text.trim() && !image) { setError('Add a message or attach an image'); return; }
    setExtracting(true); setError(''); setExtracted(null);
    const result = await api.extractVaultFromImage(circleId, text, image?.base64, image?.mimeType);
    setExtracting(false);
    if (result.success && result.data) {
      setExtracted(result.data as ExtractedData);
    } else {
      setError(result.error || 'Could not extract data');
    }
  };

  const handleConfirm = async (data: Record<string, any>) => {
    if (!extracted) return;
    const meta = INTENT_META[extracted.intent];
    if (!meta.apiTable) { setError('Cannot save this type of item yet'); return; }
    setSaving(true); setError('');
    const result = await api.addVaultItem(circleId, meta.apiTable, data);
    setSaving(false);
    if (result.success) {
      setMessage(`✓ Added to vault`);
      setExtracted(null);
      setText('');
      setImage(null);
      onVaultUpdated?.();
      setTimeout(() => setMessage(''), 4000);
    } else {
      setError(result.error || 'Failed to save');
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
          padding: '0.5rem 1rem', borderRadius: '20px', border: '1.5px dashed var(--primary)',
          background: 'transparent', color: 'var(--primary)', cursor: 'pointer',
          fontSize: '0.85rem', fontWeight: 500, marginBottom: '1rem',
        }}
      >
        ✨ Smart fill from image or text
      </button>
    );
  }

  return (
    <div style={{
      border: '1.5px solid var(--primary)', borderRadius: '12px',
      padding: '1rem', marginBottom: '1.5rem', background: 'var(--bg-primary)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>✨ Smart Vault Fill</span>
        <button onClick={() => { setOpen(false); setExtracted(null); setError(''); setMessage(''); }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1.1rem', padding: '0 4px' }}>✕</button>
      </div>

      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
        Tell me what to add, or attach a photo of a prescription, insurance card, or doctor's note — I'll extract and pre-fill the form.
      </p>

      <textarea
        className="form-input"
        rows={2}
        placeholder={`e.g. "Add Amlodipine 5mg, once daily at night" or attach a photo below`}
        value={text}
        onChange={e => setText(e.target.value)}
        style={{ resize: 'vertical', fontSize: '0.875rem', marginBottom: '0.5rem' }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
        <input ref={fileInputRef} type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={handleImagePick} />
        <button className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}>
          📷 Attach image
        </button>
        {image && (
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            {image.name}
            <button onClick={() => setImage(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.8rem', padding: 0 }}>✕</button>
          </span>
        )}
        <button className="btn btn-primary btn-sm" onClick={handleExtract} disabled={extracting} style={{ marginLeft: 'auto' }}>
          {extracting ? 'Extracting…' : 'Extract & fill'}
        </button>
      </div>

      {error && <p style={{ color: 'var(--error)', fontSize: '0.82rem', margin: '0 0 0.5rem' }}>{error}</p>}
      {message && <p style={{ color: 'var(--success, #22c55e)', fontSize: '0.82rem', margin: '0 0 0.5rem' }}>{message}</p>}

      {extracted && extracted.intent !== 'unknown' && (
        <ConfirmationForm
          extracted={extracted}
          onConfirm={handleConfirm}
          onDiscard={() => setExtracted(null)}
          saving={saving}
        />
      )}
      {extracted && extracted.intent === 'unknown' && (
        <div style={{ padding: '0.75rem', background: 'var(--bg-secondary)', borderRadius: '8px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Could not identify the type of vault item. Try adding more detail (e.g. "Add this as a contact" or "This is a prescription").
        </div>
      )}
    </div>
  );
}
