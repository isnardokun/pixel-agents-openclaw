// Agent detail panel — HTML overlay, populated on canvas click

import { AgentState, AgentAppearance, HardwareState } from './types';
import { saveAppearance } from './appearance';

export interface AgentConfig {
  id: string;
  name: string;
  authProfile: string;  // e.g. "google:default"
  provider: string;     // e.g. "google"
  models: string[];     // available model IDs
}

let panelEl: HTMLElement | null = null;
let closeFn: (() => void) | null = null;

export function initPanel(onClose: () => void): void {
  closeFn = onClose;
  panelEl = document.getElementById('agent-panel');
  document.getElementById('panel-close-btn')?.addEventListener('click', hidePanel);
  // Close on backdrop click
  document.getElementById('panel-backdrop')?.addEventListener('click', hidePanel);
  // Hardware modal close
  document.getElementById('hw-modal-close')?.addEventListener('click', () => {
    const modal = document.getElementById('hardware-modal');
    if (modal) modal.style.display = 'none';
  });
  document.getElementById('hardware-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      (e.currentTarget as HTMLElement).style.display = 'none';
    }
  });
}

export function showPanel(agent: AgentState, config: AgentConfig | null, appearance?: AgentAppearance): void {
  if (!panelEl) return;

  // Header
  set('panel-agent-name', `${agent.emoji ?? ''} ${agent.name}`);
  set('panel-agent-id', agent.id);
  setHtml('panel-status-badge', statusBadge(agent.visualState));

  // Model / config
  if (config) {
    set('panel-model', config.authProfile);
    set('panel-provider', config.provider);
    set('panel-models-list', config.models.slice(0, 5).join(', ') || '—');
  } else {
    set('panel-model', '—');
    set('panel-provider', '—');
    set('panel-models-list', '—');
  }

  // Cron jobs
  const cronHtml = agent.cronJobs.length === 0
    ? '<p class="panel-empty">No scheduled tasks</p>'
    : agent.cronJobs.map(job => {
        const statusClass = job.status === 'error' ? 'job-error'
          : job.status === 'ok' ? 'job-ok' : 'job-neutral';
        const nextStr = job.nextRunAtMs
          ? new Date(job.nextRunAtMs).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
          : '—';
        const durationStr = job.durationMs > 0
          ? job.durationMs < 60000
            ? `${(job.durationMs / 1000).toFixed(1)}s`
            : `${(job.durationMs / 60000).toFixed(1)}m`
          : '';
        const errBadge = job.consecutiveErrors > 0
          ? `<span class="err-badge">${job.consecutiveErrors} err</span>` : '';
        return `
          <div class="cron-job ${statusClass}">
            <div class="job-header">
              <span class="job-name">${esc(job.name)}</span>
              ${errBadge}
              <span class="job-status">${esc(job.status)}</span>
            </div>
            <div class="job-meta">
              Next: ${nextStr}${durationStr ? ` · Last: ${durationStr}` : ''}
            </div>
            ${job.summary ? `<div class="job-summary">${esc(job.summary.substring(0, 100))}</div>` : ''}
          </div>`;
      }).join('');
  setHtml('panel-cron-section', cronHtml);

  // Activity
  const activityStr = agent.lastActivity > 0
    ? `Last active: ${timeAgo(agent.lastActivity)}`
    : 'No recent activity recorded';
  set('panel-activity', activityStr);

  // Appearance section
  if (appearance) {
    showAppearanceSection(agent.id, appearance);
  }

  // Show
  document.getElementById('panel-backdrop')!.style.display = 'block';
  panelEl.style.display = 'flex';
}

export function showAppearanceSection(agentId: string, appearance: AgentAppearance): void {
  const el = document.getElementById('panel-appearance-section');
  if (!el) return;

  const hairColors  = ['#2A1A0A', '#A05010', '#888888', '#F5D08A', '#8B0000', '#1A3A1A', '#3A2060', '#CCCCCC'];
  const outfitColors = ['#4A90D9', '#2ECC71', '#E67E22', '#9B59B6', '#E74C3C', '#1ABC9C', '#34495E', '#F39C12'];
  const skinTones   = ['#FDDBB4', '#D4A870', '#A0724A', '#6B4226'];
  const accessories: Array<AgentAppearance['accessory']> = ['none', 'glasses', 'headset', 'hat', 'cap'];
  const accLabels   = ['—', '👓', '🎧', '🎩', '🧢'];

  function makeSwatches(colors: string[], field: keyof AgentAppearance, current: string): string {
    return `<div class="swatch-row" data-field="${field}">` +
      colors.map(c => `<button class="swatch${c === current ? ' swatch-selected' : ''}" data-color="${c}" style="background:${c}"></button>`).join('') +
      `</div>`;
  }

  el.innerHTML = `
    <div class="appearance-row">
      <span class="info-label">Hair</span>
      ${makeSwatches(hairColors, 'hairColor', appearance.hairColor)}
    </div>
    <div class="appearance-row">
      <span class="info-label">Outfit</span>
      ${makeSwatches(outfitColors, 'outfitColor', appearance.outfitColor)}
    </div>
    <div class="appearance-row">
      <span class="info-label">Skin</span>
      ${makeSwatches(skinTones, 'skinTone', appearance.skinTone)}
    </div>
    <div class="appearance-row">
      <span class="info-label">Accessory</span>
      <div class="accessory-row">
        ${accessories.map((acc, i) => `<button class="acc-btn${acc === appearance.accessory ? ' acc-selected' : ''}" data-acc="${acc}">${accLabels[i]}</button>`).join('')}
      </div>
    </div>
  `;

  let current = { ...appearance };

  el.querySelectorAll('.swatch-row').forEach(row => {
    row.querySelectorAll('.swatch').forEach(btn => {
      btn.addEventListener('click', () => {
        const field = (row as HTMLElement).dataset.field as keyof AgentAppearance;
        const color = (btn as HTMLElement).dataset.color!;
        (current as any)[field] = color;
        row.querySelectorAll('.swatch').forEach(b => b.classList.remove('swatch-selected'));
        btn.classList.add('swatch-selected');
        saveAppearance(agentId, current);
        document.dispatchEvent(new CustomEvent('appearance-changed', { detail: { agentId, appearance: { ...current } } }));
      });
    });
  });

  el.querySelectorAll('.acc-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const acc = (btn as HTMLElement).dataset.acc as AgentAppearance['accessory'];
      current.accessory = acc;
      el.querySelectorAll('.acc-btn').forEach(b => b.classList.remove('acc-selected'));
      btn.classList.add('acc-selected');
      saveAppearance(agentId, current);
      document.dispatchEvent(new CustomEvent('appearance-changed', { detail: { agentId, appearance: { ...current } } }));
    });
  });
}

export function showHardwarePanel(hw: HardwareState | null): void {
  const modal = document.getElementById('hardware-modal');
  const body  = document.getElementById('hw-modal-body');
  if (!modal || !body) return;

  function bar(pct: number, color: string): string {
    const fill = Math.max(0, Math.min(100, pct));
    return `<div class="hw-bar"><div class="hw-bar-fill" style="width:${fill}%;background:${color}"></div></div>`;
  }

  function fmtBytes(b: number): string {
    if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(1)}GB`;
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(0)}MB`;
    return `${b}B`;
  }

  function barColor(pct: number): string {
    return pct > 85 ? '#FF4444' : pct > 60 ? '#FFAA00' : '#00CC44';
  }

  if (!hw) {
    body.innerHTML = '<div class="hw-row hw-offline">No hardware data available</div>';
    modal.style.display = 'flex';
    return;
  }

  const cpuColor = barColor(hw.cpu.pct);
  const ramColor = barColor(hw.mem.pct);
  const gpuUtilColor = hw.gpu ? barColor(hw.gpu.utilPct) : '#444';
  const vramPct = hw.gpu ? Math.round((hw.gpu.memUsedMB / hw.gpu.memTotalMB) * 100) : 0;
  const vramColor = hw.gpu ? (vramPct > 90 ? '#FF4444' : '#9955FF') : '#444';

  const cpuSection = `
    <div class="hw-section">
      <div class="hw-section-title">PROCESSOR</div>
      ${hw.cpu.model ? `<div class="hw-row"><span class="hw-label">Model</span><span class="hw-val hw-val-sm">${esc(hw.cpu.model)}</span></div>` : ''}
      <div class="hw-row"><span class="hw-label">Cores</span><span class="hw-val">${hw.cpu.count}</span></div>
      <div class="hw-row"><span class="hw-label">Load 1/5/15</span><span class="hw-val">${hw.cpu.loadAvg.map(v => v.toFixed(2)).join(' / ')}</span></div>
      <div class="hw-row"><span class="hw-label">Usage</span><span class="hw-val">${hw.cpu.pct}%</span></div>
      ${bar(hw.cpu.pct, cpuColor)}
    </div>`;

  const memSection = `
    <div class="hw-section">
      <div class="hw-section-title">MEMORY</div>
      <div class="hw-row"><span class="hw-label">Used</span><span class="hw-val">${fmtBytes(hw.mem.usedBytes)} / ${fmtBytes(hw.mem.totalBytes)}</span></div>
      <div class="hw-row"><span class="hw-label">Usage</span><span class="hw-val">${hw.mem.pct}%</span></div>
      ${bar(hw.mem.pct, ramColor)}
    </div>`;

  const gpuPowerRow = hw.gpuExtra
    ? `<div class="hw-row"><span class="hw-label">Power</span><span class="hw-val">${hw.gpuExtra.powerW.toFixed(1)}W &nbsp; Core ${hw.gpuExtra.clockGrMhz}MHz</span></div>`
    : '';
  const gpuSection = hw.gpu ? `
    <div class="hw-section">
      <div class="hw-section-title">GPU</div>
      <div class="hw-row"><span class="hw-label">Model</span><span class="hw-val hw-val-sm">${esc(hw.gpu.name)}</span></div>
      <div class="hw-row"><span class="hw-label">Util</span><span class="hw-val">${hw.gpu.utilPct}%</span></div>
      ${bar(hw.gpu.utilPct, gpuUtilColor)}
      <div class="hw-row"><span class="hw-label">VRAM</span><span class="hw-val">${hw.gpu.memUsedMB} / ${hw.gpu.memTotalMB} MB</span></div>
      ${bar(vramPct, vramColor)}
      <div class="hw-row"><span class="hw-label">Temp</span><span class="hw-val" style="color:${hw.gpu.tempC > 70 ? '#FF4444' : '#AAAACC'}">${hw.gpu.tempC}°C</span></div>
      ${gpuPowerRow}
    </div>` : `<div class="hw-section"><div class="hw-section-title">GPU</div><div class="hw-row hw-offline">Not available</div></div>`;

  const ollamaRows = hw.ollamaDetail && hw.ollamaDetail.length > 0
    ? hw.ollamaDetail.map(m => `<div class="hw-row"><span class="hw-label hw-label-sm">${esc(m.name)}</span><span class="hw-val" style="color:#FFAA00">${m.sizeVramMB > 0 ? m.sizeVramMB + 'MB VRAM' : 'loaded'}</span></div>`).join('')
    : hw.ollama.models.length > 0
      ? hw.ollama.models.map(m => `<div class="hw-row"><span class="hw-label hw-label-sm">${esc(m)}</span><span class="hw-val" style="color:#FFAA00">loaded</span></div>`).join('')
      : '<div class="hw-row hw-offline">No models loaded</div>';
  const ollamaSection = `
    <div class="hw-section">
      <div class="hw-section-title">OLLAMA</div>
      ${ollamaRows}
    </div>`;

  const diskSection = hw.disk ? (() => {
    const diskUsedPct = Math.round((hw.disk.usedBytes / hw.disk.totalBytes) * 100);
    const diskColor = barColor(diskUsedPct);
    return `
    <div class="hw-section">
      <div class="hw-section-title">DISK (~/.openclaw)</div>
      <div class="hw-row"><span class="hw-label">Used</span><span class="hw-val">${fmtBytes(hw.disk.usedBytes)} / ${fmtBytes(hw.disk.totalBytes)}</span></div>
      <div class="hw-row"><span class="hw-label">Avail</span><span class="hw-val">${fmtBytes(hw.disk.availBytes)} (${100 - diskUsedPct}%)</span></div>
      ${bar(diskUsedPct, diskColor)}
    </div>`;
  })() : '';

  body.innerHTML = cpuSection + memSection + gpuSection + ollamaSection + diskSection;
  modal.style.display = 'flex';
}

export function hidePanel(): void {
  if (panelEl) panelEl.style.display = 'none';
  const bd = document.getElementById('panel-backdrop');
  if (bd) bd.style.display = 'none';
  closeFn?.();
}

export function updatePanel(agent: AgentState): void {
  if (!panelEl || panelEl.style.display === 'none') return;
  const nameEl = document.getElementById('panel-agent-name');
  if (nameEl && nameEl.textContent?.includes(agent.name)) {
    // Same agent — refresh status
    setHtml('panel-status-badge', statusBadge(agent.visualState));
    set('panel-activity',
      agent.lastActivity > 0 ? `Last active: ${timeAgo(agent.lastActivity)}` : 'No recent activity');
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────

function set(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setHtml(id: string, html: string): void {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function statusBadge(state: string): string {
  const colors: Record<string, string> = {
    working: '#22c55e', error: '#ef4444', sleeping: '#6b7280',
    delivering: '#f59e0b', reading: '#06b6d4', idle: '#9ca3af',
  };
  const c = colors[state] ?? '#9ca3af';
  return `<span class="status-badge" style="background:${c}">${state}</span>`;
}

function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return new Date(ms).toLocaleDateString('es-CO');
}
