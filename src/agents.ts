// Agent state tracker — derives visual state from gateway health + cron file data

import { GatewayConnection } from './gateway';
import { AgentState, Bubble, CronJobState, HardwareState, ActivityType } from './types';
import { AgentLayout, computeLayout, agentColor, agentEmoji } from './layout';
import type { AgentConfig } from './panel';

const ACTIVE_WINDOW        = 5 * 60 * 1000;        // 5 min  → working
const IDLE_TIMEOUT         = 2 * 60 * 60 * 1000;   // 2 h    → sleeping
const CRON_RECENT          = 10 * 60 * 1000;        // 10 min: cron just ran → still "working"
const CRON_OVERDUE_MAX     = 30 * 60 * 1000;        // 30 min: scheduled but no completion yet
const BUBBLE_DURATION      = 20 * 1000;             // 20s  bubble
const CRON_POLL_INTERVAL   = 30 * 1000;             // 30s  cron poll
const HW_POLL_INTERVAL     = 10 * 1000;             // 10s  hardware poll
const ACTIVITY_CHECK_INTERVAL = 15_000;             // 15s  activity check

export class AgentTracker {
  private agents = new Map<string, AgentState>();
  private agentOrder: string[] = [];          // stable insertion-order IDs
  private agentConfigs = new Map<string, AgentConfig>();
  private onChange: () => void;
  private cronPollTimer: number | null = null;
  private hwPollTimer: number | null = null;
  private activityTimer: number | null = null;
  private activityRng = Math.random.bind(Math);
  private lastCronStates = new Map<string, string>();
  private hardware: HardwareState | null = null;

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }

  getAll(): AgentState[] {
    return this.agentOrder.map(id => this.agents.get(id)!).filter(Boolean);
  }

  getLayouts(): AgentLayout[] {
    const simple = this.agentOrder.map(id => ({
      id,
      name: this.agents.get(id)?.name ?? id,
    }));
    return computeLayout(simple);
  }

  getConfig(id: string): AgentConfig | null {
    return this.agentConfigs.get(id) ?? null;
  }

  getHardware(): HardwareState | null {
    return this.hardware;
  }

  connectToGateway(gw: GatewayConnection): void {
    gw.on('connected', async () => {
      try {
        const health = await gw.callHealth();
        this.processHealth(health);
      } catch (e) {
        console.warn('[agents] Initial health fetch failed:', e);
      }
      await this.fetchCronData();
      await this.fetchAgentConfigs();
      this.recalcStates();
      this.onChange();
      this.startCronPoll();
      await this.fetchHardware();
      this.startHardwarePoll();
      this.startActivityTimer();
    });

    gw.on('health.update', (health: any) => {
      this.processHealth(health);
      this.recalcStates();
      this.onChange();
    });

    gw.on('disconnected', () => {
      this.stopCronPoll();
      this.stopHardwarePoll();
      this.stopActivityTimer();
    });
  }

  private ensureAgent(id: string, name?: string): AgentState {
    if (!this.agents.has(id)) {
      const { color, secondary: secondaryColor } = agentColor(id);
      this.agents.set(id, {
        id,
        name: name ?? id,
        emoji: agentEmoji(id),
        color,
        secondaryColor,
        visualState: 'idle',
        lastActivity: 0,
        cronJobs: [],
        bubble: null,
        tokenUsage: { input: 0, output: 0 },
        activity: null,
      });
      // Maintain stable order: insert sorted by ID for determinism
      this.agentOrder.push(id);
      this.agentOrder.sort();
    } else if (name && this.agents.get(id)!.name === id) {
      this.agents.get(id)!.name = name;
    }
    return this.agents.get(id)!;
  }

  private processHealth(health: any): void {
    if (!health?.agents) return;
    const now = Date.now();

    for (const agentData of health.agents) {
      const id: string = agentData.agentId;
      if (!id) continue;
      const agent = this.ensureAgent(id, agentData.name);

      const recent = agentData.sessions?.recent ?? [];
      if (recent.length > 0) {
        const newest = recent[0];
        const ts = newest.updatedAt ?? (now - (newest.age ?? Infinity));
        if (ts > agent.lastActivity) agent.lastActivity = ts;
      }
    }
  }

  private async fetchCronData(): Promise<void> {
    try {
      const resp = await fetch('/api/cron');
      if (!resp.ok) return;
      const data = await resp.json();
      this.processCronJobs(data.jobs ?? []);
    } catch (e) {
      console.warn('[agents] Cron fetch failed:', e);
    }
  }

  private async fetchAgentConfigs(): Promise<void> {
    try {
      const resp = await fetch('/api/agents');
      if (!resp.ok) return;
      const data = await resp.json();
      for (const cfg of (data.agents ?? [])) {
        this.agentConfigs.set(cfg.id, cfg);
        // Also ensure agent exists with proper name
        this.ensureAgent(cfg.id, cfg.name);
      }
    } catch (e) {
      console.warn('[agents] Config fetch failed:', e);
    }
  }

  private processCronJobs(jobs: any[]): void {
    for (const agent of this.agents.values()) agent.cronJobs = [];

    for (const job of jobs) {
      const id: string = job.agentId;
      if (!id || !job.enabled) continue;
      const agent = this.ensureAgent(id);
      const state = job.state ?? {};

      agent.cronJobs.push({
        name: job.name ?? job.id,
        status: state.lastRunStatus ?? 'never',
        summary: state.lastSummary ?? '',
        durationMs: state.lastDurationMs ?? 0,
        nextRunAtMs: state.nextRunAtMs ?? null,
        lastRunAtMs: state.lastRunAtMs ?? null,
        consecutiveErrors: state.consecutiveErrors ?? 0,
      } satisfies CronJobState);

      const jobKey = job.id ?? job.name;
      const prevStatus = this.lastCronStates.get(jobKey);
      const curStatus  = state.lastRunStatus;

      if (prevStatus && prevStatus !== curStatus) {
        if (curStatus === 'error') {
          this.setBubble(id, {
            text: `Error in ${job.name}: ${(state.lastError ?? 'unknown').substring(0, 60)}`,
            type: 'error',
            expiresAt: Date.now() + 60000,
          });
        } else if (curStatus === 'ok' && prevStatus === 'error') {
          this.setBubble(id, {
            text: `${job.name} recovered!`,
            type: 'success',
            expiresAt: Date.now() + BUBBLE_DURATION,
          });
        }
      }
      this.lastCronStates.set(jobKey, curStatus ?? '');

      if (state.lastRunAtMs && state.lastRunAtMs > agent.lastActivity) {
        agent.lastActivity = state.lastRunAtMs;
      }
    }
  }

  private setBubble(id: string, bubble: Bubble): void {
    const agent = this.agents.get(id);
    if (agent) agent.bubble = bubble;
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
      if (agent.bubble && now > agent.bubble.expiresAt) agent.bubble = null;

      // 1. error
      const hasError = agent.cronJobs.some(j => j.consecutiveErrors >= 1 && j.status === 'error');
      if (hasError) { agent.visualState = 'error'; continue; }

      // 2. working — any of:
      //   a. lastActivity within ACTIVE_WINDOW
      const elapsed = now - agent.lastActivity;
      const recentActivity = agent.lastActivity > 0 && elapsed < ACTIVE_WINDOW;

      //   b. any cronJob.lastRunAtMs ran < CRON_RECENT ago
      const cronJustRan = agent.cronJobs.some(j =>
        j.lastRunAtMs !== null && (now - j.lastRunAtMs) < CRON_RECENT
      );

      //   c. scheduled time passed, no completion yet (probably running)
      const cronOverdue = agent.cronJobs.some(j =>
        j.nextRunAtMs !== null &&
        j.nextRunAtMs < now &&
        (now - j.nextRunAtMs) < CRON_OVERDUE_MAX &&
        (j.lastRunAtMs === null || j.lastRunAtMs < j.nextRunAtMs)
      );

      if (recentActivity || cronJustRan || cronOverdue) {
        agent.visualState = 'working'; continue;
      }

      // 3. sleeping
      if (agent.lastActivity > 0 && elapsed > IDLE_TIMEOUT) {
        agent.visualState = 'sleeping'; continue;
      }

      // 4. idle (fallback)
      agent.visualState = 'idle';
    }
  }

  private async fetchHardware(): Promise<void> {
    try {
      const resp = await fetch('/api/hardware');
      if (!resp.ok) return;
      this.hardware = await resp.json();
    } catch (e) {
      console.warn('[agents] Hardware fetch failed:', e);
    }
  }

  private startHardwarePoll(): void {
    this.stopHardwarePoll();
    this.hwPollTimer = window.setInterval(async () => {
      await this.fetchHardware();
      this.onChange();
    }, HW_POLL_INTERVAL);
  }

  private stopHardwarePoll(): void {
    if (this.hwPollTimer) {
      clearInterval(this.hwPollTimer);
      this.hwPollTimer = null;
    }
  }

  private startActivityTimer(): void {
    this.stopActivityTimer();
    this.activityTimer = window.setInterval(() => {
      this.tickActivities();
      this.onChange();
    }, ACTIVITY_CHECK_INTERVAL);
  }

  private stopActivityTimer(): void {
    if (this.activityTimer) {
      clearInterval(this.activityTimer);
      this.activityTimer = null;
    }
  }

  private tickActivities(): void {
    const now = Date.now();
    const layouts = this.getLayouts();

    for (const agent of this.agents.values()) {
      // Clear finished activities
      if (agent.activity) {
        const { startedAt, walkMs, stayMs } = agent.activity;
        if (now > startedAt + walkMs + stayMs + walkMs) {
          agent.activity = null;
        }
        continue; // don't start new while one is running
      }

      // Only idle or sleeping agents do activities
      if (agent.visualState !== 'idle' && agent.visualState !== 'sleeping') continue;

      // 20% chance per 15s tick
      if (this.activityRng() > 0.20) continue;

      const layout = layouts.find(l => l.id === agent.id);
      if (!layout) continue;

      // Pick random activity
      const types: ActivityType[] = ['coffee', 'water', 'stretch', 'whiteboard', 'meeting'];
      const type = types[Math.floor(this.activityRng() * types.length)];

      const targets: Record<ActivityType, { x: number; y: number }> = {
        coffee:     { x: 162, y: 204 },
        water:      { x: 319, y: 207 },
        stretch:    { x: layout.deskX, y: layout.deskY },
        whiteboard: { x: 55,  y: 36  },
        meeting:    { x: 168, y: 120 },
      };

      agent.activity = {
        type,
        startedAt: now,
        walkMs: type === 'stretch' ? 0 : 2500,
        stayMs: 8000 + Math.floor(this.activityRng() * 6000),
        targetX: targets[type].x,
        targetY: targets[type].y,
        deskX: layout.deskX,
        deskY: layout.deskY,
      };
    }
  }

  tick(): void { this.recalcStates(); }
}
