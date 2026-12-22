/**
 * careAgent.js — Provider-agnostic AI agent service for Karuna.
 *
 * Builds a structured care context from a circle's vault data and routes
 * queries to whichever LLM provider is configured via AI_PROVIDER env var.
 *
 * Supported providers:
 *   anthropic  — Claude (default, best reasoning)
 *   openai     — GPT-4o-mini (fallback, already configured on this server)
 *   gemini     — Google Gemini (future)
 *
 * The care context is intentionally provider-agnostic: a plain JSON object
 * that any model can reason over. We never send raw DB rows to the model.
 */

const axios = require('axios');

const PROVIDER = process.env.AI_PROVIDER || 'anthropic';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// ── Care context builder ──────────────────────────────────────────────────────
// Transforms raw vault rows into a compact, structured context object the AI
// can reason over. Never includes raw account numbers or file data.

function buildCareContext(circle, vaultData) {
  const ctx = {
    patient: {
      name: circle.care_recipient_name || circle.name || 'the patient',
      whatsappNumber: circle.whatsapp_number || null,
      preferredLanguage: circle.preferred_language || 'English',
    },
    medications: (vaultData.medications || []).map(m => ({
      name: m.name,
      dosage: m.dosage || null,
      frequency: m.frequency || null,
      timing: m.timing || null,
      prescribedBy: m.doctor_name || null,
      notes: m.notes || null,
    })),
    doctors: (vaultData.doctors || []).map(d => ({
      name: d.name,
      specialty: d.specialty || null,
      phone: d.phone || null,
      hospital: d.hospital || null,
    })),
    appointments: (vaultData.appointments || []).map(a => ({
      title: a.title,
      date: a.appointment_date || null,
      doctor: a.doctor_name || null,
      location: a.location || null,
    })),
    contacts: (vaultData.contacts || []).map(c => ({
      name: c.name,
      relationship: c.relationship || null,
      phone: c.phone || null,
      isEmergency: c.is_emergency || false,
    })),
    documents: (vaultData.documents || []).map(d => ({
      type: d.type,
      title: d.title || d.name,
      expiryDate: d.expiry_date || null,
    })),
    accounts: (vaultData.accounts || []).map(a => ({
      type: a.type,
      name: a.name,
      institution: a.institution || null,
      // never include account numbers, UPI IDs, or sensitive fields
    })),
  };
  return ctx;
}

// ── System prompt ─────────────────────────────────────────────────────────────

function buildSystemPrompt(ctx) {
  return `You are Karuna, a warm and knowledgeable care assistant for Indian families caring for elderly parents.

You are helping a family member (the caregiver) who is looking after ${ctx.patient.name}. You have access to ${ctx.patient.name}'s structured care information.

CARE CONTEXT:
${JSON.stringify(ctx, null, 2)}

GUIDELINES:
- Be warm, concise, and helpful. This is a family care context — not a clinical one.
- Answer in the same language the caregiver uses. If they write in Hindi or Hinglish, respond in kind.
- Keep responses brief — this may appear on WhatsApp. 2–4 sentences is usually enough.
- If the question requires medical advice beyond the data you have, recommend they consult ${ctx.patient.name}'s doctor.
- Never invent information not present in the care context.
- If you don't have enough data to answer well, say so honestly and suggest what information would help.
- Refer to the patient by name (${ctx.patient.name}), not as "the patient" or "your parent".`;
}

// ── Provider implementations ──────────────────────────────────────────────────

async function callAnthropic(systemPrompt, userMessage) {
  if (!ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY not configured');

  const response = await axios.post(
    'https://api.anthropic.com/v1/messages',
    {
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    },
    {
      headers: {
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      timeout: 30000,
    }
  );

  return response.data.content[0].text;
}

async function callOpenAI(systemPrompt, userMessage) {
  if (!OPENAI_API_KEY) throw new Error('OPENAI_API_KEY not configured');

  const response = await axios.post(
    'https://api.openai.com/v1/chat/completions',
    {
      model: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
      max_tokens: 1024,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
    },
    {
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        'content-type': 'application/json',
      },
      timeout: 30000,
    }
  );

  return response.data.choices[0].message.content;
}

async function callGemini(systemPrompt, userMessage) {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY not configured');

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const response = await axios.post(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
    {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      generationConfig: { maxOutputTokens: 1024 },
    },
    {
      headers: { 'content-type': 'application/json' },
      timeout: 30000,
    }
  );

  return response.data.candidates[0].content.parts[0].text;
}

// ── Main query function ───────────────────────────────────────────────────────

async function query({ circle, vaultData, message, provider }) {
  const ctx = buildCareContext(circle, vaultData);
  const systemPrompt = buildSystemPrompt(ctx);
  const resolvedProvider = provider || PROVIDER;

  switch (resolvedProvider) {
    case 'openai':
      return callOpenAI(systemPrompt, message);
    case 'gemini':
      return callGemini(systemPrompt, message);
    case 'anthropic':
    default:
      return callAnthropic(systemPrompt, message);
  }
}

module.exports = { query, buildCareContext };
