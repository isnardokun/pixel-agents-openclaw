// Pixel Agents for OpenClaw — Main entry point

import { GatewayConnection } from './gateway';
import { AgentTracker } from './agents';
import { Renderer } from './renderer';

const params = new URLSearchParams(window.location.search);
const gatewayHost = params.get('host') || 'localhost';
const gatewayPort = params.get('port') || '18789';
const urlToken = params.get('token') || '';

const statusEl = document.getElementById('status')!;
const tokenInput = document.getElementById('token-input') as HTMLInputElement;
const connectBtn = document.getElementById('connect-btn') as HTMLButtonElement;
const setupPanel = document.getElementById('setup')!;
const canvas = document.getElementById('office') as HTMLCanvasElement;

function updateStatus(text: string, connected: boolean): void {
  statusEl.textContent = text;
  statusEl.className = connected ? 'connected' : 'disconnected';
}

function startApp(authToken: string): void {
  setupPanel.style.display = 'none';
  canvas.style.display = 'block';

  try { localStorage.setItem('pa-token', authToken); } catch {}

  const wsUrl = `ws://${gatewayHost}:${gatewayPort}/`;
  const gw = new GatewayConnection(wsUrl, authToken);
  const tracker = new AgentTracker(() => {});
  const renderer = new Renderer(canvas, tracker);

  tracker.connectToGateway(gw);

  gw.on('connected', () => {
    updateStatus('Connected to OpenClaw Gateway', true);
  });

  gw.on('disconnected', () => {
    updateStatus('Disconnected — reconnecting...', false);
  });

  updateStatus('Connecting...', false);
  gw.connect();
  renderer.start();
}

// Try to auto-detect token
async function init(): Promise<void> {
  // Priority: URL param > localStorage > /api/token (dev server only)
  const savedToken = localStorage.getItem('pa-token') || '';

  if (urlToken) {
    startApp(urlToken);
    return;
  }

  if (savedToken) {
    tokenInput.value = savedToken;
  }

  // Try auto-fetch from dev server proxy
  try {
    const resp = await fetch('/api/token');
    if (resp.ok) {
      const data = await resp.json();
      if (data.token) {
        tokenInput.value = data.token;
        // Auto-connect if we got the token
        startApp(data.token);
        return;
      }
    }
  } catch {
    // Not available (production build) — show manual input
  }
}

connectBtn.addEventListener('click', () => {
  const t = tokenInput.value.trim();
  if (t) startApp(t);
});

tokenInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') connectBtn.click();
});

init();
