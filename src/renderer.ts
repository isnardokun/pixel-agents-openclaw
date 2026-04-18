// Canvas 2D renderer — draws the office scene with animated agents

import { AgentTracker } from './agents';

import {
  drawCharacter, drawDesk, drawActivityIndicator,
  drawServerRack, drawWhiteboard, drawCorkboard, drawBookshelf,
  drawFilingCabinet, drawCoffeeStation, drawPlant, drawMeetingTable,
  drawWaterCooler, drawCeilingLight, drawClock,
  drawHardwarePanel,
  SPRITE_SIZE,
} from './sprites';
import { drawBubble } from './bubbles';
import { initPanel, showPanel, hidePanel, updatePanel, showHardwarePanel } from './panel';
import { loadAppearances } from './appearance';
import type { AgentAppearance, AgentActivity } from './types';

const CANVAS_W = 360;
const CANVAS_H = 280;
const S = SPRITE_SIZE.scale;
const WORK_FRAME_RATE = 0.25;

function agentActivityPos(activity: AgentActivity, now: number): { x: number; y: number } {
  const { startedAt, walkMs, stayMs, targetX, targetY, deskX, deskY } = activity;
  const elapsed = now - startedAt;

  if (walkMs === 0) {
    // stretch — stays at desk
    return { x: deskX, y: deskY };
  }

  if (elapsed < walkMs) {
    // walking there
    const t = elapsed / walkMs;
    return { x: Math.round(deskX + (targetX - deskX) * t), y: Math.round(deskY + (targetY - deskY) * t) };
  }
  if (elapsed < walkMs + stayMs) {
    // at activity
    return { x: targetX, y: targetY };
  }
  // walking back
  const t = (elapsed - walkMs - stayMs) / walkMs;
  return { x: Math.round(targetX + (deskX - targetX) * t), y: Math.round(targetY + (deskY - targetY) * t) };
}

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private tracker: AgentTracker;
  private frame = 0;
  private frameTimer = 0;
  private lastTime = 0;
  private bgCache: HTMLCanvasElement | null = null;
  private lastBgFrame = -1;
  private selectedAgentId: string | null = null;
  private appearances = new Map<string, AgentAppearance>();

  constructor(canvas: HTMLCanvasElement, tracker: AgentTracker) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.tracker = tracker;

    canvas.width  = CANVAS_W * S;
    canvas.height = CANVAS_H * S;
    canvas.style.width  = `${CANVAS_W * S}px`;
    canvas.style.height = `${CANVAS_H * S}px`;
    canvas.style.imageRendering = 'pixelated';
    this.ctx.imageSmoothingEnabled = false;

    this.appearances = loadAppearances();
    document.addEventListener('appearance-changed', (e: Event) => {
      const ce = e as CustomEvent<{ agentId: string; appearance: AgentAppearance }>;
      this.appearances.set(ce.detail.agentId, ce.detail.appearance);
    });

    initPanel(() => { this.selectedAgentId = null; });
    canvas.addEventListener('click', this.handleClick);
    canvas.style.cursor = 'default';
    canvas.addEventListener('mousemove', this.handleMouseMove);
  }

  start(): void {
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private loop = (time: number): void => {
    const dt = Math.min((time - this.lastTime) / 1000, 0.1);
    this.lastTime = time;
    this.frameTimer += dt;
    if (this.frameTimer >= WORK_FRAME_RATE) {
      this.frame++;
      this.frameTimer = 0;
    }
    if (this.frame % 20 === 0) this.tracker.tick();
    this.render();
    requestAnimationFrame(this.loop);
  };

  private render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    if (this.frame !== this.lastBgFrame) {
      this.bgCache = this.renderBackground(this.frame);
      this.lastBgFrame = this.frame;
    }
    ctx.drawImage(this.bgCache!, 0, 0);

    const layouts = this.tracker.getLayouts();
    const agents  = this.tracker.getAll();
    const agentMap = new Map(agents.map(a => [a.id, a]));

    const now = Date.now();
    for (const layout of layouts) {
      const agent = agentMap.get(layout.id);
      if (!agent) continue;

      const appearance = this.appearances.get(layout.id);
      drawDesk(ctx, layout.deskX, layout.deskY, layout.color, layout.label, layout.id, appearance);

      const animFrame = this.getAnimFrame(agent.visualState);

      if (agent.activity) {
        const pos = agentActivityPos(agent.activity, now);
        // Draw character at activity position
        drawCharacter(ctx, pos.x, pos.y, layout.color, layout.secondaryColor,
          'working', animFrame, layout.id, appearance);
        // Draw activity indicator above head
        drawActivityIndicator(ctx, pos.x, pos.y, agent.activity.type, this.frame);
        // Bubble follows the agent
        if (agent.bubble) {
          drawBubble(ctx, pos.x, pos.y, agent.bubble.text, agent.bubble.type);
        }
      } else {
        drawCharacter(ctx, layout.deskX, layout.deskY, layout.color, layout.secondaryColor,
          agent.visualState, animFrame, layout.id, appearance);
        this.drawStatusDot(ctx, layout.deskX, layout.deskY, agent.visualState);

        if (agent.bubble) {
          drawBubble(ctx, layout.deskX, layout.deskY, agent.bubble.text, agent.bubble.type);
        }
      }

      // Selection highlight (always at desk position for consistency)
      if (this.selectedAgentId === layout.id) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.6 + 0.3 * Math.sin(this.frame * 0.4);
        ctx.strokeRect((layout.deskX - 6) * S, (layout.deskY - 2) * S, 30 * S, 54 * S);
        ctx.globalAlpha = 1;
      }

      // Refresh panel if this is the selected agent
      if (this.selectedAgentId === layout.id && this.frame % 8 === 0) {
        updatePanel(agent);
      }
    }

    this.drawStatusBar(ctx, w, h);
  }

  // ── click / hover ──────────────────────────────────────────────────────────

  private logicalPos(e: MouseEvent): { lx: number; ly: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width  / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      lx: (e.clientX - rect.left) * scaleX / S,
      ly: (e.clientY - rect.top)  * scaleY / S,
    };
  }

  private hitAgent(lx: number, ly: number): string | null {
    for (const layout of this.tracker.getLayouts()) {
      const x0 = layout.deskX - 6;
      const y0 = layout.deskY - 2;
      const x1 = layout.deskX + 24;
      const y1 = layout.deskY + 52;
      if (lx >= x0 && lx <= x1 && ly >= y0 && ly <= y1) return layout.id;
    }
    return null;
  }

  private handleClick = (e: MouseEvent): void => {
    const { lx, ly } = this.logicalPos(e);

    // Check if click hits the hardware panel area
    if (lx >= 4 && lx <= 56 && ly >= 105 && ly <= 190) {
      showHardwarePanel(this.tracker.getHardware());
      return;
    }

    const id = this.hitAgent(lx, ly);
    if (!id) { hidePanel(); this.selectedAgentId = null; return; }

    this.selectedAgentId = id;
    const agent = this.tracker.getAll().find(a => a.id === id);
    if (!agent) return;
    showPanel(agent, this.tracker.getConfig(id), this.appearances.get(id));
  };

  private handleMouseMove = (e: MouseEvent): void => {
    const { lx, ly } = this.logicalPos(e);
    const hwHit = lx >= 4 && lx <= 56 && ly >= 105 && ly <= 190;
    this.canvas.style.cursor = (hwHit || this.hitAgent(lx, ly)) ? 'pointer' : 'default';
  };

  // ── animation ─────────────────────────────────────────────────────────────

  private getAnimFrame(state: string): number {
    const f = this.frame;
    switch (state) {
      case 'working':   return f % 4;
      case 'reading':   return Math.floor(f / 3) % 2;
      case 'sleeping':  return Math.floor(f / 5) % 3;
      case 'error':     return f % 2;
      case 'delivering':return Math.floor(f / 2) % 2;
      default:          return Math.floor(f / 8) % 2;
    }
  }

  private drawStatusDot(ctx: CanvasRenderingContext2D, x: number, y: number, state: string): void {
    const colors: Record<string, string> = {
      working: '#00DD00', reading: '#00BBDD', delivering: '#FFD700',
      error: '#FF3333', sleeping: '#666688', idle: '#888888',
    };
    const color = colors[state] ?? '#888';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((x + 16) * S + 2 * S, (y + 2) * S, 2 * S, 0, Math.PI * 2);
    ctx.fill();

    if (state === 'working' || state === 'error') {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.3 + 0.3 * Math.sin(this.frame * 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc((x + 16) * S + 2 * S, (y + 2) * S, 3 * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ── background ────────────────────────────────────────────────────────────

  private renderBackground(frame: number): HTMLCanvasElement {
    const bg = document.createElement('canvas');
    bg.width  = this.canvas.width;
    bg.height = this.canvas.height;
    const ctx = bg.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const w = bg.width, h = bg.height;

    // Floor — wood planks
    ctx.fillStyle = '#2A2018';
    ctx.fillRect(0, 20 * S, w, h - 20 * S);
    for (let row = 0; row < 30; row++) {
      const py = 20 * S + row * 9 * S;
      ctx.fillStyle = row % 2 === 0 ? '#2E2418' : '#32291C';
      ctx.fillRect(0, py, w, 9 * S);
      ctx.fillStyle = '#1A140E';
      ctx.fillRect(0, py + 8 * S, w, 1 * S);
    }
    ctx.fillStyle = '#1A140E';
    ctx.globalAlpha = 0.4;
    for (let col = 0; col < 10; col++) {
      ctx.fillRect(col * 36 * S, 20 * S, 1 * S, h);
      ctx.fillRect(col * 36 * S + 18 * S, 20 * S, 1 * S, h);
    }
    ctx.globalAlpha = 1;

    // Top wall
    ctx.fillStyle = '#323248';
    ctx.fillRect(0, 0, w, 22 * S);
    ctx.fillStyle = '#3A3A50';
    ctx.fillRect(0, 18 * S, w, 4 * S);
    ctx.fillStyle = '#4A4A68';
    ctx.fillRect(0, 18 * S, w, 1 * S);
    ctx.fillStyle = '#282840';
    ctx.fillRect(0, 21 * S, w, 1 * S);
    ctx.fillStyle = '#28284A';
    ctx.fillRect(0, 8 * S, w, 2 * S);
    ctx.fillStyle = '#2E2E44';
    ctx.fillRect(0, 22 * S, 2 * S, h - 22 * S);
    ctx.fillRect(w - 2 * S, 22 * S, 2 * S, h - 22 * S);

    // Ceiling lights
    drawCeilingLight(ctx, 120, 5, true, frame);
    drawCeilingLight(ctx, 240, 5, true, frame);

    // Clock
    drawClock(ctx, 172, 3);

    // HQ sign
    ctx.fillStyle = '#5A5A80';
    ctx.fillRect(56 * S, 4 * S, 70 * S, 10 * S);
    ctx.fillStyle = '#3A3A60';
    ctx.fillRect(56 * S, 4 * S, 70 * S, 1 * S);
    ctx.fillStyle = '#9999CC';
    ctx.font = `bold ${4 * S}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('OPENCLAW HQ', 91 * S, 11 * S);
    ctx.textAlign = 'start';

    // Window
    ctx.fillStyle = '#1A2A3A';
    ctx.fillRect(200 * S, 4 * S, 28 * S, 14 * S);
    ctx.fillStyle = '#2A4A6A';
    ctx.fillRect(201 * S, 5 * S, 26 * S, 12 * S);
    ctx.fillStyle = '#4A5060';
    ctx.fillRect(213 * S, 5 * S, 1 * S, 12 * S);
    ctx.fillRect(201 * S, 10 * S, 26 * S, 1 * S);
    ctx.fillStyle = 'rgba(180,220,255,0.15)';
    ctx.fillRect(202 * S, 6 * S, 10 * S, 4 * S);

    // Left side furniture
    drawServerRack(ctx, 4, 22, frame);
    drawHardwarePanel(ctx, 4, 105, this.tracker.getHardware(), frame);
    drawWhiteboard(ctx, 20, 22);
    drawPlant(ctx, 3, 143, false);

    // Right side furniture
    drawCorkboard(ctx, 288, 22);
    drawFilingCabinet(ctx, 344, 22);

    // Center corridor
    drawMeetingTable(ctx, 148, 115);
    drawCoffeeStation(ctx, 158, 218, frame);
    drawWaterCooler(ctx, 316, 220);

    // Bibliotecario zone
    drawBookshelf(ctx, 338, 105);

    // Felipe zone
    drawFilingCabinet(ctx, 4, 158);

    // Plants — corners
    drawPlant(ctx, 0, 238, true);
    drawPlant(ctx, 348, 238, true);
    drawPlant(ctx, 0, 44, false);
    drawPlant(ctx, 350, 44, false);

    // Floor mats (computed from current layouts)
    const matColors = ['#4A3A50', '#2A4A38', '#5A3A20', '#3A2A4A',
                       '#5A2A2A', '#2A4A4A', '#4A4A2A', '#2A2A4A',
                       '#4A3A2A', '#2A4A3A', '#3A2A4A', '#3A3A2A'];
    const layouts = this.tracker.getLayouts();
    layouts.forEach((layout, i) => {
      const mc = matColors[i % matColors.length];
      ctx.fillStyle = mc;
      ctx.globalAlpha = 0.35;
      ctx.fillRect((layout.deskX - 6) * S, (layout.deskY + 12) * S, 34 * S, 30 * S);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = mc;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      ctx.strokeRect((layout.deskX - 6) * S, (layout.deskY + 12) * S, 34 * S, 30 * S);
      ctx.globalAlpha = 1;
    });

    ctx.fillStyle = '#1A1A28';
    ctx.fillRect(0, 21 * S, w, 1 * S);

    return bg;
  }

  // ── status bar ────────────────────────────────────────────────────────────

  private drawStatusBar(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const barH = 24 * S, barY = h - barH;
    ctx.fillStyle = 'rgba(20, 20, 30, 0.92)';
    ctx.fillRect(0, barY, w, barH);
    ctx.fillStyle = '#4A90D9';
    ctx.fillRect(0, barY, w, 1 * S);

    const now = new Date();
    const timeStr = now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    ctx.fillStyle = '#AAAACC';
    ctx.font = `${3.5 * S}px monospace`;
    ctx.fillText(timeStr, 4 * S, barY + 8 * S);

    // Hardware stats after clock
    const hw = this.tracker.getHardware();
    if (hw) {
      let hwStr = `CPU ${hw.cpu.pct}% · RAM ${hw.mem.pct}%`;
      if (hw.gpu) hwStr += ` · GPU ${hw.gpu.utilPct}% ${hw.gpu.tempC}°C`;
      ctx.fillStyle = '#666688';
      ctx.font = `${2.5 * S}px monospace`;
      ctx.fillText(hwStr, 28 * S, barY + 8 * S);
    }

    const agents = this.tracker.getAll();
    let nextJob: { name: string; time: number } | null = null;
    for (const agent of agents) {
      for (const job of agent.cronJobs) {
        if (job.nextRunAtMs && (!nextJob || job.nextRunAtMs < nextJob.time)) {
          nextJob = { name: job.name, time: job.nextRunAtMs };
        }
      }
    }
    if (nextJob) {
      const nextStr = new Date(nextJob.time).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
      ctx.fillStyle = '#888899';
      ctx.font = `${3 * S}px monospace`;
      ctx.fillText(`Next: ${nextJob.name} @ ${nextStr}`, 4 * S, barY + 16 * S);
    }

    // Agent count + status dots
    const summary = agents.map(a =>
      a.visualState === 'error'   ? '\u{1F534}' :
      a.visualState === 'working' ? '\u{1F7E2}' :
      a.visualState === 'sleeping'? '\u{1F7E4}' : '\u{26AA}'
    ).join(' ');
    ctx.font = `${4 * S}px monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(summary, w - 4 * S, barY + 12 * S);
    ctx.textAlign = 'start';

    // Agent count label
    ctx.fillStyle = '#666677';
    ctx.font = `${3 * S}px monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(`${agents.length} agents`, w - 4 * S, barY + 20 * S);
    ctx.textAlign = 'start';
  }
}
