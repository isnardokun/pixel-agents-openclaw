export type AgentId = 'main' | 'analista' | 'rafael' | 'bibliotecario';

export type VisualState = 'idle' | 'working' | 'reading' | 'delivering' | 'error' | 'sleeping';

export interface CronJobState {
  name: string;
  status: string;
  summary: string;
  durationMs: number;
  nextRunAtMs: number | null;
  consecutiveErrors: number;
}

export interface Bubble {
  text: string;
  type: 'info' | 'error' | 'success';
  expiresAt: number;
}

export interface AgentState {
  id: AgentId;
  name: string;
  emoji: string;
  color: string;
  visualState: VisualState;
  lastActivity: number;
  cronJobs: CronJobState[];
  bubble: Bubble | null;
  tokenUsage: { input: number; output: number };
}

export interface AgentVisual {
  id: AgentId;
  name: string;
  emoji: string;
  color: string;
  secondaryColor: string;
  deskX: number;
  deskY: number;
  deskLabel: string;
  deskProps: string[];
}

export const AGENT_VISUALS: AgentVisual[] = [
  {
    id: 'main',
    name: 'Jarvis',
    emoji: '\u{1F916}',
    color: '#4A90D9',
    secondaryColor: '#2C5F8A',
    deskX: 80,
    deskY: 60,
    deskLabel: 'JARVIS',
    deskProps: ['monitor', 'monitor', 'headset'],
  },
  {
    id: 'analista',
    name: 'Analista',
    emoji: '\u{1F50D}',
    color: '#2ECC71',
    secondaryColor: '#1A8B4C',
    deskX: 240,
    deskY: 60,
    deskLabel: 'ANALISTA',
    deskProps: ['monitor', 'newspaper', 'coffee'],
  },
  {
    id: 'rafael',
    name: 'Felipe.2',
    emoji: '\u{1F4F1}',
    color: '#E67E22',
    secondaryColor: '#A85C18',
    deskX: 80,
    deskY: 170,
    deskLabel: 'FELIPE.2',
    deskProps: ['phone', 'telegram', 'calendar'],
  },
  {
    id: 'bibliotecario',
    name: 'Bibliotecario',
    emoji: '\u{1F4DA}',
    color: '#9B59B6',
    secondaryColor: '#6C3483',
    deskX: 240,
    deskY: 170,
    deskLabel: 'BIBLIOTECARIO',
    deskProps: ['bookshelf', 'graph', 'magnifier'],
  },
];
