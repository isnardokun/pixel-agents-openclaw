# Pixel Agents for OpenClaw

A pixel-art office visualization for [OpenClaw](https://github.com/openclaw) multi-agent systems. Watch your AI agents come to life as animated characters at their desks — working, idling, sleeping, or raising errors — in real time.

Inspired by the [Pixel Agents VS Code extension](https://marketplace.visualstudio.com/items?itemName=pablodelucca.pixel-agents) by Pablo De Lucca.

---

## What It Looks Like

A 1080×840 pixel-art canvas showing a top-down office with four permanent workstations. Each agent has a unique character design, personalized desk props, and animated states.

| Agent | Character | Desk |
|-------|-----------|------|
| **Jarvis** (main) | Blue outfit, headset | Dual monitors with green terminal |
| **Analista** | Green outfit, glasses | News monitor, newspaper stack |
| **Felipe.2** (rafael) | Orange outfit | Chat interface, desk phone |
| **Bibliotecario** | Purple outfit | Graph monitor, stacked books |

The office includes a server rack, whiteboard with flow diagrams, cork board with pinned papers, filing cabinets, bookshelves, a meeting table, coffee station, water cooler, plants, ceiling lights, and a live wall clock.

---

## Agent States

| State | Trigger | Visual |
|-------|---------|--------|
| `working` | Session active in last 60 seconds | Bouncing arms animation |
| `reading` | (future: read tool calls) | Leaning forward |
| `delivering` | Cron job completed delivery | Raised arm with envelope |
| `error` | Cron job with `consecutiveErrors >= 1` | Red flash, `!` above head |
| `sleeping` | No activity for 10+ minutes | Head down, floating `Zzz` |
| `idle` | Default fallback | Slow idle sway |

Speech bubbles appear on cron state changes:
- **Error:** shows first 60 chars of error message (persists until recovery)
- **Recovery:** "✓ JobName recovered!" (20 seconds)

---

## How It Works

```
OpenClaw Gateway (ws://localhost:18789)
       │
       │  WebSocket — handshake as webchat-ui
       │  RPC: health (polled every 15s)
       ▼
  gateway.ts ──────────────────────────────────────────────────►  agents.ts
  GatewayConnection                                              AgentTracker
  - connect.challenge → sendConnect()                           - processHealth()
  - health RPC → emit('health.update')                         - processCronJobs()
  - reconnect with 3s backoff                                   - recalcStates()
                                                                 - bubble logic
  Vite dev server proxy                                               │
  /api/cron   → ~/.openclaw/cron/jobs.json   ──────────────────────►│
  /api/token  → ~/.openclaw/openclaw.json                            │
                                                                      ▼
                                                               renderer.ts
                                                               Renderer (Canvas 2D)
                                                               - 60 fps game loop
                                                               - background cache (4 fps)
                                                               - drawCharacter + drawDesk
                                                               - speech bubbles
                                                               - status bar
```

### Activity Detection

Agent activity is derived from two independent sources:

1. **Gateway `health` RPC** — returns `agents[].sessions.recent[]` with `updatedAt` timestamps. Polled every 15 seconds.
2. **`/api/cron` proxy** — reads `~/.openclaw/cron/jobs.json` directly. Polled every 30 seconds. Provides `lastRunAtMs`, `lastRunStatus`, `consecutiveErrors`, `nextRunAtMs`.

`recalcStates()` runs on every data update:
1. Clear expired bubbles
2. `error` if any cron job has `consecutiveErrors >= 1` and `status === 'error'`
3. `working` if `lastActivity` was within the last 60 seconds
4. `sleeping` if `lastActivity` is older than 10 minutes
5. `idle` otherwise

### WebSocket Protocol

OpenClaw uses a challenge-response handshake. The client must respond to `connect.challenge` with a `connect` RPC:

```json
{
  "type": "req",
  "id": "pa-1",
  "method": "connect",
  "params": {
    "minProtocol": 3,
    "maxProtocol": 3,
    "client": { "id": "webchat-ui", "version": "1.0.0", "mode": "webchat" },
    "role": "operator",
    "scopes": ["operator.read"],
    "caps": ["tool-events"],
    "auth": { "token": "YOUR_TOKEN" }
  }
}
```

> **Note:** `client.id` must be `"webchat-ui"` (or another recognized constant). Custom IDs are rejected by the gateway's schema validation.

The `health` RPC is the only one reliably available without elevated device-identity scopes. Cron data is read directly from the filesystem via the Vite middleware to avoid scope restrictions.

---

## Installation

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- A running [OpenClaw](https://github.com/openclaw) gateway on `localhost:18789`
- Your gateway auth token (see [Configuration](#configuration))

### Setup

```bash
git clone https://github.com/isnardokun/pixel-agents-openclaw.git
cd pixel-agents-openclaw
npm install
```

### Development mode (recommended)

```bash
npm run dev
```

Opens at `http://localhost:5173`. The dev server automatically:
- Proxies `/api/cron` → `~/.openclaw/cron/jobs.json`
- Proxies `/api/token` → `~/.openclaw/openclaw.json` (auto-connects if token is found)

You should see the office load and auto-connect within 2–3 seconds.

### Production build

```bash
npm run build
# Output in dist/ — serve with any static file server
```

To serve the built files with a simple server:

```bash
npx serve dist
```

Or point your OpenClaw gateway's static file route to `dist/`.

---

## Configuration

### Token

Your gateway auth token is in `~/.openclaw/openclaw.json`:

```json
{
  "gateway": {
    "auth": {
      "token": "your-token-here"
    }
  }
}
```

**Priority order for token detection:**
1. URL query param: `?token=YOUR_TOKEN`
2. `localStorage` (saved from previous session)
3. `/api/token` auto-fetch (dev server only)
4. Manual input on the setup screen

### Custom gateway host/port

Pass via URL params:

```
http://localhost:5173/?host=192.168.1.10&port=18789
```

### Adapting to your agents

Edit `src/types.ts` — the `AGENT_VISUALS` array defines the four agents, their desk positions, colors, and labels:

```typescript
export const AGENT_VISUALS: AgentVisual[] = [
  {
    id: 'main',          // Must match OpenClaw agent ID
    name: 'Jarvis',
    color: '#4A90D9',
    secondaryColor: '#2C5F8A',
    deskX: 80,           // Logical canvas X (canvas is 360×280)
    deskY: 60,
    deskLabel: 'JARVIS',
    deskProps: ['monitor', 'monitor', 'headset'],
  },
  // ... 3 more agents
];
```

To change which agent ID maps to which desk, update the `id` field to match your `~/.openclaw/agents/` directory names.

---

## Project Structure

```
pixel-agents-openclaw/
├── src/
│   ├── main.ts        # Entry point — token detection, app bootstrap
│   ├── gateway.ts     # WebSocket connection to OpenClaw gateway
│   ├── agents.ts      # Agent state tracker (health + cron polling)
│   ├── renderer.ts    # Canvas 2D game loop and scene composition
│   ├── sprites.ts     # Procedural pixel art — characters and furniture
│   ├── bubbles.ts     # Speech bubble rendering
│   └── types.ts       # Shared TypeScript types and AGENT_VISUALS config
├── index.html         # App shell + CSS
├── vite.config.ts     # Vite config + /api/cron and /api/token middleware
├── tsconfig.json
└── package.json
```

### Key rendering details

- **Canvas:** 360×280 logical pixels, rendered at 3× scale (1080×840)
- **`image-rendering: pixelated`** — no interpolation, crisp pixel art
- **Game loop:** `requestAnimationFrame` at 60 fps; animation frame counter advances at 4 fps (0.25s)
- **Background cache:** Redrawn at 4 fps to animate server rack LEDs, coffee steam, and ceiling light glow
- **All sprites procedural:** No sprite sheet files — every character, desk, and piece of furniture is drawn with `fillRect` and `strokeRect` calls on a `CanvasRenderingContext2D`

---

## Extending

### Adding a new agent

1. Add an entry to `AGENT_VISUALS` in `src/types.ts` with a unique `deskX`/`deskY` position
2. Add a case in `sprites.ts` → `drawDesk()` switch for your agent's desk props
3. Optionally add character accessories in `drawCharacter()` (like the headset for Jarvis)
4. Update `CANVAS_W`/`CANVAS_H` in `renderer.ts` if you need more space

### Adding a new visual state

1. Add the state string to the `VisualState` union in `src/types.ts`
2. Handle it in `drawCharacter()` for body/arm animation
3. Handle it in `AgentTracker.recalcStates()` for detection logic
4. Add a color to `drawStatusDot()` in `renderer.ts`

### Using with a different agent system

The gateway connection is OpenClaw-specific, but the renderer is generic. To adapt:

1. Replace `gateway.ts` with your own data source
2. Keep `AgentTracker` — just call `processHealth()` / `processCronJobs()` with equivalent data
3. Map your agent IDs to entries in `AGENT_VISUALS`

---

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

---

## License

MIT — see [LICENSE](LICENSE).
