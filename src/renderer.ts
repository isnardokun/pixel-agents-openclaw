// Canvas 2D renderer — draws the office scene with animated agents

import { AgentTracker } from './agents';
import { AGENT_VISUALS } from './types';
import {
  drawCharacter,
  drawDesk,
  drawServerRack,
  drawWhiteboard,
  drawCorkboard,
  drawBookshelf,
  drawFilingCabinet,
  drawCoffeeStation,
  drawPlant,
  drawMeetingTable,
  drawWaterCooler,
  drawCeilingLight,
  drawClock,
  SPRITE_SIZE,
} from './sprites';
import { drawBubble } from './bubbles';

const CANVAS_W = 360;
const CANVAS_H = 280;
const S = SPRITE_SIZE.scale;

// Animation timing
const WORK_FRAME_RATE = 0.25;   // seconds per frame when working

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private tracker: AgentTracker;
  private frame = 0;
  private frameTimer = 0;
  private lastTime = 0;
  private bgCache: HTMLCanvasElement | null = null;
  private lastBgFrame = -1;

  constructor(canvas: HTMLCanvasElement, tracker: AgentTracker) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.tracker = tracker;

    // Set canvas size
    canvas.width = CANVAS_W * S;
    canvas.height = CANVAS_H * S;
    canvas.style.width = `${CANVAS_W * S}px`;
    canvas.style.height = `${CANVAS_H * S}px`;
    canvas.style.imageRendering = 'pixelated';

    // Disable smoothing for pixel-perfect rendering
    this.ctx.imageSmoothingEnabled = false;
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

    // Update agent states periodically
    if (this.frame % 20 === 0) {
      this.tracker.tick();
    }

    this.render();
    requestAnimationFrame(this.loop);
  };

  private render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Rebuild background cache whenever frame advances (4fps)
    if (this.frame !== this.lastBgFrame) {
      this.bgCache = this.renderBackground(this.frame);
      this.lastBgFrame = this.frame;
    }
    ctx.drawImage(this.bgCache!, 0, 0);

    // Draw desks and agents
    const agents = this.tracker.getAll();
    for (let i = 0; i < AGENT_VISUALS.length; i++) {
      const visual = AGENT_VISUALS[i];
      const agent = agents[i];

      // Draw desk with agent-specific props
      drawDesk(ctx, visual.deskX, visual.deskY, visual.color, visual.deskLabel, visual.id);

      // Draw character with agent-specific accessories
      const animFrame = this.getAnimFrame(agent.visualState);
      drawCharacter(
        ctx,
        visual.deskX,
        visual.deskY,
        visual.color,
        visual.secondaryColor,
        agent.visualState,
        animFrame,
        visual.id,
      );

      // Draw status indicator
      this.drawStatusDot(ctx, visual.deskX, visual.deskY, agent.visualState);

      // Draw bubble if active
      if (agent.bubble) {
        drawBubble(ctx, visual.deskX, visual.deskY, agent.bubble.text, agent.bubble.type);
      }
    }

    // Draw status bar
    this.drawStatusBar(ctx, w, h);
  }

  private getAnimFrame(state: string): number {
    const f = this.frame;
    switch (state) {
      case 'working': return f % 4;
      case 'reading': return Math.floor(f / 3) % 2;
      case 'sleeping': return Math.floor(f / 5) % 3;
      case 'error': return f % 2;
      case 'delivering': return Math.floor(f / 2) % 2;
      default: return Math.floor(f / 8) % 2;
    }
  }

  private drawStatusDot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    state: string,
  ): void {
    const colors: Record<string, string> = {
      working: '#00DD00',
      reading: '#00BBDD',
      delivering: '#FFD700',
      error: '#FF3333',
      sleeping: '#666688',
      idle: '#888888',
    };
    const color = colors[state] || '#888';

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc((x + 16) * S + 2 * S, (y + 2) * S, 2 * S, 0, Math.PI * 2);
    ctx.fill();

    // Pulse effect for working/error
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

  private renderBackground(frame: number): HTMLCanvasElement {
    const bg = document.createElement('canvas');
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const ctx = bg.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const w = bg.width;
    const h = bg.height;

    // ── FLOOR ─────────────────────────────────────────────────────────────────
    // Base floor color — warm dark wood
    ctx.fillStyle = '#2A2018';
    ctx.fillRect(0, 20 * S, w, h - 20 * S);

    // Wood plank pattern (horizontal stripes)
    for (let row = 0; row < 30; row++) {
      const py = 20 * S + row * 9 * S;
      ctx.fillStyle = row % 2 === 0 ? '#2E2418' : '#32291C';
      ctx.fillRect(0, py, w, 9 * S);
      // Plank seam
      ctx.fillStyle = '#1A140E';
      ctx.fillRect(0, py + 8 * S, w, 1 * S);
    }

    // Plank column seams (vertical, offset per row)
    ctx.fillStyle = '#1A140E';
    ctx.globalAlpha = 0.4;
    for (let col = 0; col < 10; col++) {
      ctx.fillRect(col * 36 * S, 20 * S, 1 * S, h);
    }
    // Offset columns (staggered)
    for (let col = 0; col < 10; col++) {
      ctx.fillRect(col * 36 * S + 18 * S, 20 * S, 1 * S, h);
    }
    ctx.globalAlpha = 1;

    // ── WALLS ─────────────────────────────────────────────────────────────────
    // Top wall panel
    ctx.fillStyle = '#323248';
    ctx.fillRect(0, 0, w, 22 * S);

    // Wainscoting (lower wall trim)
    ctx.fillStyle = '#3A3A50';
    ctx.fillRect(0, 18 * S, w, 4 * S);
    ctx.fillStyle = '#4A4A68';
    ctx.fillRect(0, 18 * S, w, 1 * S);
    ctx.fillStyle = '#282840';
    ctx.fillRect(0, 21 * S, w, 1 * S);

    // Wall accent stripe
    ctx.fillStyle = '#28284A';
    ctx.fillRect(0, 8 * S, w, 2 * S);

    // Left wall (side)
    ctx.fillStyle = '#2E2E44';
    ctx.fillRect(0, 22 * S, 2 * S, h - 22 * S);

    // Right wall (side)
    ctx.fillStyle = '#2E2E44';
    ctx.fillRect(w - 2 * S, 22 * S, 2 * S, h - 22 * S);

    // ── CEILING LIGHTS ────────────────────────────────────────────────────────
    // Two overhead lights above each column of desks
    drawCeilingLight(ctx, 120, 5, true, frame);
    drawCeilingLight(ctx, 240, 5, true, frame);

    // ── CLOCK on wall ─────────────────────────────────────────────────────────
    drawClock(ctx, 172, 3);

    // ── SIGN ──────────────────────────────────────────────────────────────────
    ctx.fillStyle = '#5A5A80';
    ctx.fillRect(56 * S, 4 * S, 70 * S, 10 * S);
    ctx.fillStyle = '#3A3A60';
    ctx.fillRect(56 * S, 4 * S, 70 * S, 1 * S);
    ctx.fillStyle = '#9999CC';
    ctx.font = `bold ${4 * S}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('OPENCLAW HQ', 91 * S, 11 * S);
    ctx.textAlign = 'start';

    // ── LEFT WING — Jarvis zone ────────────────────────────────────────────────
    // Server rack (tall cabinet next to Jarvis, left wall)
    drawServerRack(ctx, 4, 22, frame);

    // Whiteboard on wall (above Jarvis desk)
    drawWhiteboard(ctx, 20, 22);

    // Small plant on top of filing cabinet
    drawPlant(ctx, 3, 143, false);

    // ── RIGHT WING — Analista zone ─────────────────────────────────────────────
    // Cork board above Analista desk
    drawCorkboard(ctx, 288, 22);

    // Filing cabinet near Analista (right wall)
    drawFilingCabinet(ctx, 344, 22);

    // ── CENTER CORRIDOR ────────────────────────────────────────────────────────
    // Meeting table in center between the two rows of desks
    drawMeetingTable(ctx, 148, 115);

    // Coffee station bottom-center
    drawCoffeeStation(ctx, 158, 218, frame);

    // Water cooler (bottom, near right)
    drawWaterCooler(ctx, 316, 220);

    // ── BIBLIOTECARIO ZONE (bottom-right) ─────────────────────────────────────
    // Bookshelf along right wall
    drawBookshelf(ctx, 338, 105);

    // ── FELIPE ZONE (bottom-left) ─────────────────────────────────────────────
    // Filing cabinet near Felipe
    drawFilingCabinet(ctx, 4, 158);

    // ── PLANTS — corners ──────────────────────────────────────────────────────
    drawPlant(ctx, 0, 238, true);          // bottom-left corner, large
    drawPlant(ctx, 348, 238, true);        // bottom-right corner, large
    drawPlant(ctx, 0, 44, false);          // top-left small
    drawPlant(ctx, 350, 44, false);        // top-right small

    // ── AREA DIVIDERS (subtle, not dashed) ────────────────────────────────────
    ctx.strokeStyle = '#1A1408';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5;
    // Horizontal mid-corridor stripe
    ctx.beginPath();
    ctx.moveTo(20 * S, 155 * S);
    ctx.lineTo(w - 20 * S, 155 * S);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // ── FLOOR MATS under each desk ────────────────────────────────────────────
    const matPositions = [
      { x: 80, color: '#4A3A50' },   // Jarvis (blue-purple)
      { x: 240, color: '#2A4A38' },  // Analista (dark green)
      { x: 80, color: '#5A3A20', yOff: 110 },    // Felipe (brown)
      { x: 240, color: '#3A2A4A', yOff: 110 },   // Bibliotecario (purple)
    ];
    const matY = [76, 76, 186, 186];
    const matColors = ['#4A3A50', '#2A4A38', '#5A3A20', '#3A2A4A'];
    for (let i = 0; i < 4; i++) {
      const mx = AGENT_VISUALS[i].deskX - 8;
      const my = AGENT_VISUALS[i].deskY + 14;
      ctx.fillStyle = matColors[i];
      ctx.globalAlpha = 0.35;
      ctx.fillRect((mx - 2) * S, (my - 2) * S, 36 * S, 32 * S);
      ctx.globalAlpha = 1;
      // Mat border
      ctx.strokeStyle = matColors[i];
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      ctx.strokeRect((mx - 2) * S, (my - 2) * S, 36 * S, 32 * S);
      ctx.globalAlpha = 1;
    }

    // ── WINDOW on right wall (decorative) ────────────────────────────────────
    ctx.fillStyle = '#1A2A3A';
    ctx.fillRect(200 * S, 4 * S, 28 * S, 14 * S);
    ctx.fillStyle = '#2A4A6A';
    ctx.fillRect(201 * S, 5 * S, 26 * S, 12 * S);
    // Window frame
    ctx.fillStyle = '#4A5060';
    ctx.fillRect(213 * S, 5 * S, 1 * S, 12 * S);
    ctx.fillRect(201 * S, 10 * S, 26 * S, 1 * S);
    // Light reflection
    ctx.fillStyle = 'rgba(180,220,255,0.15)';
    ctx.fillRect(202 * S, 6 * S, 10 * S, 4 * S);

    // ── CABLE CONDUIT (baseboard cable tray) ─────────────────────────────────
    ctx.fillStyle = '#1A1A28';
    ctx.fillRect(0, 21 * S, w, 1 * S);

    return bg;
  }

  private drawStatusBar(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const barH = 24 * S;
    const barY = h - barH;

    // Background
    ctx.fillStyle = 'rgba(20, 20, 30, 0.92)';
    ctx.fillRect(0, barY, w, barH);

    // Top border
    ctx.fillStyle = '#4A90D9';
    ctx.fillRect(0, barY, w, 1 * S);

    // Time
    const now = new Date();
    const timeStr = now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    ctx.fillStyle = '#AAAACC';
    ctx.font = `${3.5 * S}px monospace`;
    ctx.fillText(timeStr, 4 * S, barY + 8 * S);

    // Next cron job
    const agents = this.tracker.getAll();
    let nextJob: { name: string; time: number; agentName: string } | null = null;
    for (const agent of agents) {
      for (const job of agent.cronJobs) {
        if (job.nextRunAtMs && (!nextJob || job.nextRunAtMs < nextJob.time)) {
          nextJob = { name: job.name, time: job.nextRunAtMs, agentName: agent.name };
        }
      }
    }

    if (nextJob) {
      const nextTime = new Date(nextJob.time);
      const nextStr = nextTime.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
      ctx.fillStyle = '#888899';
      ctx.font = `${3 * S}px monospace`;
      ctx.fillText(`Next: ${nextJob.name} @ ${nextStr}`, 4 * S, barY + 16 * S);
    }

    // Agent status summary (right side)
    const summary = agents.map(a => {
      const dot = a.visualState === 'error' ? '\u{1F534}' :
                  a.visualState === 'working' ? '\u{1F7E2}' :
                  a.visualState === 'sleeping' ? '\u{1F7E4}' :
                  '\u{26AA}';
      return dot;
    }).join(' ');

    ctx.font = `${4 * S}px monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(summary, w - 4 * S, barY + 12 * S);
    ctx.textAlign = 'start';
  }
}
