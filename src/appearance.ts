// Appearance persistence — stores per-agent cosmetic choices in localStorage

import { AgentAppearance } from './types';

const STORAGE_KEY = 'pa-appearances';

const DEFAULTS: Record<string, AgentAppearance> = {
  main:          { hairColor: '#2A1A0A', outfitColor: '#4A90D9', skinTone: '#D4A870', accessory: 'headset' },
  analista:      { hairColor: '#2A4A2A', outfitColor: '#2ECC71', skinTone: '#D4A870', accessory: 'glasses' },
  rafael:        { hairColor: '#A05010', outfitColor: '#E67E22', skinTone: '#D4A870', accessory: 'none' },
  bibliotecario: { hairColor: '#3A2060', outfitColor: '#9B59B6', skinTone: '#D4A870', accessory: 'none' },
};

export function loadAppearances(): Map<string, AgentAppearance> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw) as Record<string, AgentAppearance>;
      return new Map(Object.entries(data));
    }
  } catch {}
  return new Map(Object.entries(DEFAULTS));
}

export function saveAppearance(agentId: string, app: AgentAppearance): void {
  const map = loadAppearances();
  map.set(agentId, app);
  const obj = Object.fromEntries(map);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
}

export function getAppearance(agentId: string): AgentAppearance {
  return loadAppearances().get(agentId) ?? DEFAULTS[agentId] ?? {
    hairColor: '#333', outfitColor: '#4488BB', skinTone: '#D4A870', accessory: 'none',
  };
}
