# Changelog

All notable changes to this project are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
This project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] — 2026-04-18

### Added

- Initial release
- **Canvas 2D office scene** — 360×280 logical pixels at 3× scale (1080×840)
- **Four agent workstations** with unique character designs:
  - Jarvis (main) — headset, dual monitors with green terminal
  - Analista — glasses, news monitor, newspaper stack
  - Felipe.2 (rafael) — chat interface, desk phone, tablet
  - Bibliotecario — graph monitor, stacked books, magnifying glass
- **Animated agent states:** working, reading, delivering, error, sleeping, idle
- **Speech bubbles** — cron error/recovery notifications with word wrap
- **Rich office environment:**
  - Animated server rack (LED indicators, vent slots)
  - Whiteboard with JRV → ANL → BIB flow diagram
  - Cork board with color-coded pinned papers
  - Floor-to-ceiling bookshelf (4 shelves, color-varied books)
  - Filing cabinets with labeled drawers
  - Coffee station (animated steam)
  - Meeting table with laptop, water glass, documents
  - Water cooler with hot/cold taps
  - Large and small potted plants in corners
  - Ceiling lights with radial glow
  - Live analog wall clock
  - Window with light reflection
  - Wood plank floor with staggered grain seams
  - Colored floor mats under each desk
- **OpenClaw gateway integration** via WebSocket (protocol v3):
  - `webchat-ui` client identity — no device setup required
  - Challenge-response handshake
  - `health` RPC polled every 15 seconds for session activity
  - Auto-reconnect with 3-second backoff
- **Cron job monitoring** via `/api/cron` Vite proxy (reads `~/.openclaw/cron/jobs.json`)
- **Token auto-detection:** URL param → localStorage → `/api/token` → manual input
- **Status bar** — live clock, next scheduled cron job, agent health dots
- **Status dot** with pulse animation for working/error states
- TypeScript, Vite 6, strict mode throughout

---

## [1.1.0] — 2026-04-18

### Added

- **Dynamic multi-agent layout** — auto-grid for any number of agents; positions computed from gateway `health` response, no longer hardcoded to 4 slots
- **Agent color pool** — 16 distinct colors assigned deterministically by agent ID; known agents (main, analista, rafael, bibliotecario) keep their original colors
- **Click-to-inspect panel** — click any agent to open a side panel showing:
  - Current status badge (working / idle / sleeping / error / …)
  - Auth profile and provider (e.g. `google:default`)
  - All available models from `models.json`
  - Every scheduled cron task with last status, next run time, duration, and error count
  - Consecutive error badge with red highlight
  - Last activity timestamp ("3m ago")
- **Hover cursor** — `pointer` cursor when hovering over an agent
- **Selection highlight** — pulsing white outline around the selected agent
- **`/api/agents` Vite proxy** — reads `~/.openclaw/agents/*/agent/` directories to serve config data (auth profiles, models) without requiring elevated gateway scopes
- **`layout.ts`** — new module with `computeLayout()` grid engine and `agentColor()` stable color assignment
- **`panel.ts`** — new module handling the HTML detail panel lifecycle (show / hide / live update)
- **Floor mats** — color-coded desk mats derived dynamically from layout positions

### Changed

- `types.ts` — `AgentId` is now `string` (open), not a fixed union; `AgentState` includes `secondaryColor`
- `agents.ts` — agents discovered dynamically from gateway health; `getLayouts()` replaces hardcoded `AGENT_VISUALS`; fetches `/api/agents` on connect
- `renderer.ts` — uses `tracker.getLayouts()` per frame; click + mousemove handlers added
