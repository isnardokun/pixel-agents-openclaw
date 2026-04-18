// Agent detail panel — HTML overlay, populated on canvas click

import { AgentState } from './types';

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
}

export function showPanel(agent: AgentState, config: AgentConfig | null): void {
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

  // Show
  document.getElementById('panel-backdrop')!.style.display = 'block';
  panelEl.style.display = 'flex';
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
