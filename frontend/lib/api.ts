// lib/api.ts
// Central API client — all backend calls go through here

import Constants from 'expo-constants';
import { getAuthToken } from './supabase';

const BASE = Constants.expoConfig?.extra?.apiBaseUrl || 'http://localhost:3000';

// Generic authenticated fetch
async function authFetch(path: string, options: RequestInit = {}) {
  const token = await getAuthToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(err.error || 'Request failed');
  }

  return res.json();
}

// =============================================================
// PROPERTY APIs
// =============================================================

// Step 1: Send audio → get transcript + extracted fields
export async function uploadVoice(
  audioUri: string,
  propertyType: 'house' | 'plot',
  transactionType: 'sell' | 'rent' | 'lease',
  language: 'en' | 'ta' | 'hi'
) {
  const token = await getAuthToken();
  const formData = new FormData();

  formData.append('audio', {
    uri: audioUri,
    name: 'recording.m4a',
    type: 'audio/mp4',
  } as any);
  formData.append('property_type', propertyType);
  formData.append('transaction_type', transactionType);
  formData.append('language', language);

  const res = await fetch(`${BASE}/api/properties/voice-upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Upload failed' }));
    throw new Error(err.error || 'Upload failed');
  }

  return res.json();
}

// Step 1b: Text/paste upload (skip Groq, straight to Gemini)
export async function uploadText(
  text: string,
  propertyType: 'house' | 'plot',
  transactionType: 'sell' | 'rent' | 'lease',
  language: 'en' | 'ta' | 'hi'
) {
  return authFetch('/api/properties/text-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, property_type: propertyType, transaction_type: transactionType, language }),
  });
}

// Step 2: Save confirmed property with photos
export async function saveProperty(property: any, photoUris: string[]) {
  const token = await getAuthToken();
  const formData = new FormData();

  formData.append('property', JSON.stringify(property));

  for (const uri of photoUris) {
    const filename = uri.split('/').pop() || 'photo.jpg';
    formData.append('photos', {
      uri,
      name: filename,
      type: 'image/jpeg',
    } as any);
  }

  const res = await fetch(`${BASE}/api/properties/save`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Save failed' }));
    throw new Error(err.error || 'Save failed');
  }

  return res.json();
}

// Get all properties for agent's agency
export async function getProperties(filters?: {
  type?: string;
  status?: string;
  locality?: string;
}) {
  const params = new URLSearchParams(filters as any).toString();
  return authFetch(`/api/properties?${params}`);
}

// =============================================================
// LEAD APIs
// =============================================================
export async function getLeads() {
  return authFetch('/api/leads');
}

export async function createLead(lead: {
  client_name: string;
  client_phone?: string;
  source?: string;
  status?: string;
  notes?: string;
  property_id?: string;
}) {
  return authFetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lead),
  });
}

export async function updateLeadStatus(leadId: string, status: string, notes?: string) {
  const body: Record<string, string> = { status };
  if (notes !== undefined) body.notes = notes;
  return authFetch(`/api/leads/${leadId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// =============================================================
// STITCH (Google Labs UI generation) — backend holds STITCH_API_KEY
// =============================================================

export async function getStitchStatus() {
  const res = await fetch(`${BASE}/api/stitch/status`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Stitch status failed');
  }
  return data as { ok?: boolean; connected?: boolean; projectCount?: number };
}

export async function listStitchProjects() {
  return authFetch('/api/stitch/projects');
}

export async function generateStitchScreen(
  projectId: string,
  prompt: string,
  deviceType?: 'MOBILE' | 'DESKTOP' | 'TABLET' | 'AGNOSTIC'
) {
  return authFetch(`/api/stitch/project/${encodeURIComponent(projectId)}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, deviceType }),
  }) as Promise<{ screenId: string; htmlUrl: string; imageUrl: string }>;
}

// =============================================================
// MATCHING API (stub — build next)
// =============================================================
export async function matchProperties(requirements: {
  property_type: string;
  transaction_type: string;
  bhk?: number;
  budget_min?: number;
  budget_max?: number;
  localities?: string[];
  facing?: string;
  furnishing?: string;
}) {
  const data = (await authFetch('/api/match/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requirements),
  })) as { results?: unknown[]; matches?: unknown[] };
  const results = (data.results ?? data.matches ?? []) as unknown[];
  return { ...data, results };
}
