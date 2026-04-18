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
