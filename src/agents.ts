// Agent state tracker — derives visual state from gateway health + cron file data

import { GatewayConnection } from './gateway';
import { AgentId, AgentState, Bubble, CronJobState, AGENT_VISUALS } from './types';

const ACTIVE_WINDOW = 60 * 1000;        // 60s → working
const IDLE_TIMEOUT = 10 * 60 * 1000;    // 10 min → sleeping
const BUBBLE_DURATION = 20 * 1000;      // 20s bubble display
const CRON_POLL_INTERVAL = 30 * 1000;   // 30s cron file poll

export class AgentTracker {
  private agents = new Map<AgentId, AgentState>();
  private onChange: () => void;
  private cronPollTimer: number | null = null;
  private lastCronStates = new Map<string, string>(); // jobId → lastRunStatus

  constructor(onChange: () => void) {
    this.onChange = onChange;

    for (const visual of AGENT_VISUALS) {
      this.agents.set(visual.id, {
        id: visual.id,
        name: visual.name,
        emoji: visual.emoji,
        color: visual.color,
        visualState: 'idle',
        lastActivity: 0,
        cronJobs: [],
        bubble: null,
        tokenUsage: { input: 0, output: 0 },
      });
    }
  }

  getAll(): AgentState[] {
    return Array.from(this.agents.values());
  }

  connectToGateway(gw: GatewayConnection): void {
    gw.on('connected', async () => {
      // Fetch initial health
      try {
        const health = await gw.callHealth();
        this.processHealth(health);
      } catch (e) {
        console.warn('[agents] Initial health fetch failed:', e);
      }
      // Fetch initial cron data
      await this.fetchCronData();
      this.recalcStates();
      this.onChange();

      // Start polling cron file
      this.startCronPoll();
    });

    // Listen for health updates (polled every 15s by gateway)
    gw.on('health.update', (health: any) => {
      this.processHealth(health);
      this.recalcStates();
      this.onChange();
    });

    gw.on('disconnected', () => {
      this.stopCronPoll();
    });
  }

  private processHealth(health: any): void {
    if (!health?.agents) return;

    const now = Date.now();

    for (const agentData of health.agents) {
      const agentId = agentData.agentId as AgentId;
      const agent = this.agents.get(agentId);
      if (!agent) continue;

      // Update name from gateway if available
      if (agentData.name) {
        agent.name = agentData.name;
      }

      // Find most recent session activity
      const recent = agentData.sessions?.recent || [];
      if (recent.length > 0) {
        const newest = recent[0];
        const ts = newest.updatedAt || (now - (newest.age || Infinity));
        if (ts > agent.lastActivity) {
          agent.lastActivity = ts;
        }
      }
    }
  }

  private async fetchCronData(): Promise<void> {
    try {
      const resp = await fetch('/api/cron');
      if (!resp.ok) return;
      const data = await resp.json();
      this.processCronJobs(data.jobs || []);
    } catch (e) {
      console.warn('[agents] Cron fetch failed:', e);
    }
  }

  private processCronJobs(jobs: any[]): void {
    // Clear existing
    for (const agent of this.agents.values()) {
      agent.cronJobs = [];
    }

    for (const job of jobs) {
      const agentId = job.agentId as AgentId;
      const agent = this.agents.get(agentId);
      if (!agent || !job.enabled) continue;

      const state = job.state || {};

      agent.cronJobs.push({
        name: job.name || job.id,
        status: state.lastRunStatus || 'never',
        summary: state.lastSummary || '',
        durationMs: state.lastDurationMs || 0,
        nextRunAtMs: state.nextRunAtMs || null,
        consecutiveErrors: state.consecutiveErrors || 0,
      });

      // Detect state changes for bubbles
      const jobKey = job.id || job.name;
      const prevStatus = this.lastCronStates.get(jobKey);
      const currentStatus = state.lastRunStatus;

      if (prevStatus && prevStatus !== currentStatus) {
        if (currentStatus === 'error') {
          this.setBubble(agentId, {
            text: `Error in ${job.name}: ${(state.lastError || 'unknown').substring(0, 60)}`,
            type: 'error',
            expiresAt: Date.now() + 60000,
          });
        } else if (currentStatus === 'ok' && prevStatus === 'error') {
          this.setBubble(agentId, {
            text: `${job.name} recovered!`,
            type: 'success',
            expiresAt: Date.now() + BUBBLE_DURATION,
          });
        }
      }

      this.lastCronStates.set(jobKey, currentStatus || '');

      // Track last activity from cron
      if (state.lastRunAtMs && state.lastRunAtMs > agent.lastActivity) {
        agent.lastActivity = state.lastRunAtMs;
      }
    }
  }

  private setBubble(agentId: AgentId, bubble: Bubble): void {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.bubble = bubble;
    }
  }

  private startCronPoll(): void {
    this.stopCronPoll();
    this.cronPollTimer = window.setInterval(async () => {
      await this.fetchCronData();
      this.recalcStates();
      this.onChange();
    }, CRON_POLL_INTERVAL);
  }

  private stopCronPoll(): void {
    if (this.cronPollTimer) {
      clearInterval(this.cronPollTimer);
      this.cronPollTimer = null;
    }
  }

  recalcStates(): void {
    const now = Date.now();

    for (const agent of this.agents.values()) {
      // Clear expired bubbles
      if (agent.bubble && now > agent.bubble.expiresAt) {
        agent.bubble = null;
      }

      // Check for errors first
      const hasError = agent.cronJobs.some(j => j.consecutiveErrors >= 1 && j.status === 'error');
      if (hasError) {
        agent.visualState = 'error';
        continue;
      }

      // Check if recently active
      const elapsed = now - agent.lastActivity;
      if (agent.lastActivity > 0 && elapsed < ACTIVE_WINDOW) {
        agent.visualState = 'working';
        continue;
      }

      // Sleeping if inactive for a long time
      if (agent.lastActivity > 0 && elapsed > IDLE_TIMEOUT) {
        agent.visualState = 'sleeping';
        continue;
      }

      agent.visualState = 'idle';
    }
  }

  tick(): void {
    this.recalcStates();
  }
}
