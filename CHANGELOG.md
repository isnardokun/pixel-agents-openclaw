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

---

## [1.2.0] — 2026-04-18

### Fixed

- **Activity detection completely rewritten** — previous 60-second window was too narrow; a cron job that ran for 79 seconds would already show as idle/sleeping by the next poll

### Changed

- `ACTIVE_WINDOW`: 60s → **5 minutes** (recent session activity)  
- `IDLE_TIMEOUT`: 10 minutes → **2 hours** (time with no activity before going to sleep)
- New constant `CRON_RECENT = 10 min`: if a cron job completed in the last 10 minutes → agent is `working`
- New constant `CRON_OVERDUE_MAX = 30 min`: if `nextRunAtMs` has passed AND `lastRunAtMs` predates it → job is in-flight → agent is `working`

Detection priority chain is now:
1. `error` — any cron job with `consecutiveErrors ≥ 1` AND `status === 'error'`
2. `working` — session active in last 5 min, OR cron ran < 10 min ago, OR scheduled cron is overdue (probably still running)
3. `sleeping` — last activity older than 2 hours
4. `idle` — fallback

### Added

- **Hardware monitoring panel** — pixel-art wall-mounted display below the server rack showing:
  - CPU utilization bar (green → red above 85%)
  - RAM fill bar (amber → red above 85%)
  - GPU utilization bar (blue → red above 80%), with glow animation when active
  - VRAM fill bar (purple → red above 90%)
  - Ollama loaded model name with blinking indicator when busy
  - GPU temperature warning when > 70°C
- **`/api/hardware` Vite proxy** — reads `/proc/loadavg`, `/proc/meminfo`, `nvidia-smi`, and Ollama `/api/ps`
- **Status bar hardware stats** — shows `CPU XX% · RAM XX% · GPU XX% YY°C` after the clock
- `CronJobState.lastRunAtMs` field — stored for overdue detection
- `HardwareState` type in `types.ts`
- Hardware polled every 10 seconds; stops when gateway disconnects

---

## [1.3.0] — 2026-04-18

### Added

**Idle activities (amenidades)**
- Idle/sleeping agents spontaneously get up and do things every ~15 seconds (20% chance per tick)
- Activities: `coffee` (walk to coffee station), `water` (walk to water cooler), `stretch` (arms up at desk), `whiteboard` (walk to whiteboard), `meeting` (walk to meeting table)
- Smooth linear interpolation walking animation between desk and destination
- Pixel-art activity indicator above head: ☕ mug with steam, 💧 droplet, ↑↑ arrows, ✏ pencil, tiny table
- Desk stays visible (empty) while agent is away; agent returns after 8–14 seconds
- Activity system stops when gateway disconnects

**Character appearance customization**
- Click any agent → panel now includes "Appearance" section
- Customizable: hair color (8 swatches), outfit color (8 swatches), skin tone (4 tones), accessory
- Accessories: none, glasses, headset, top hat, baseball cap
- Changes are instant — character redraws on next frame
- Preferences saved to `localStorage` — persist across sessions
- New file `src/appearance.ts` with `loadAppearances()`, `saveAppearance()`, `getAppearance()`

**Hardware detail modal**
- Click the hardware monitoring panel (left wall, below server rack) → opens full system monitor overlay
- Shows: CPU model name, core count, load averages, usage bar
- RAM: used/total in GB, percentage bar
- GPU: utilization bar, VRAM bar, temperature, power draw (W), core/mem clock (MHz)
- Ollama: each loaded model with its VRAM usage in MB
- Disk: `.openclaw` directory — used/total/available
- Bars color-coded: green → amber → red at configurable thresholds
- `/api/hardware` endpoint expanded with `cpuModel`, `gpuExtra`, `ollamaDetail`, `disk`

### Changed

- `drawCharacter()` now accepts optional `AgentAppearance` as 9th parameter
- `HardwareState` type extended with `cpu.model`, `gpuExtra`, `ollamaDetail`, `disk`
- `AgentState` extended with `activity: AgentActivity | null`
- Hardware panel area (x=4–56, y=105–190 logical) is now clickable (cursor: pointer)
