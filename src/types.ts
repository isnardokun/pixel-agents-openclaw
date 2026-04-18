export type AgentId = string;  // any agent ID from the gateway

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
  secondaryColor: string;
  visualState: VisualState;
  lastActivity: number;
  cronJobs: CronJobState[];
  bubble: Bubble | null;
  tokenUsage: { input: number; output: number };
}
