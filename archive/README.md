<p align="center">
  <img src="public/logo.png" alt="impstuff logo" width="72" height="72" />
</p>

<h1 align="center">impstuff</h1>

<p align="center">
  An offline-first, local-first all-in-one productivity workspace combining tasks, Kanban boards, a water-fill Pomodoro timer, calendar planning, rich notes, habits, expenses, a whiteboard, and developer mini tools.
</p>

---

## Features

- **Dashboard** — Daily overview of today's priorities, active Pomodoro timer, upcoming deadlines, recent notes, and focus trends.
- **To-Do List** — Natural-language quick-add parser (e.g. `"Submit report tomorrow 5pm #work !high *weekly"`), subtasks, priorities, recurring schedules (`daily`, `weekly`, `monthly`), views/filters, and shared task modal.
- **Pomodoro Timer** — Wall-clock timestamp-accurate focus timer (unaffected by background tab throttling), rising SVG water-fill clock animation with waves and bubbles, presets (`25/5`, `50/10`, `15/3`), Zen fullscreen mode, task linking, reflection notes, built-in offline ambient soundscapes (Brown Noise, Rain, Soft Static), browser notifications, and completion chime.
- **Kanban Boards** — Multi-board task views synced with the To-Do store, `@dnd-kit` card and column drag-and-drop, column shades & custom colors, WIP limits, comments, attachments, and swimlanes.
- **Calendar** — Interactive schedule with linked plans, tasks, notes, and `.ics` calendar file import.
- **Habits** — Weekly habit tracker with completion streaks and target tracking.
- **Countdowns** — Milestone countdown cards with pinning, categories, and target times.
- **Expenses** — Income/expense ledger, monthly budget tracking, category breakdowns, and styled PDF financial statement export (`jsPDF`).
- **Daily Journal** — Mood tracking, daily intentions, gratitude prompts, highlights, and brain dumps.
- **Notes & Meeting Notes** — Quick pinned notes alongside full TipTap rich-text meeting notes (tables, task checklists, meeting templates, Markdown/PDF export).
- **Read Later (Bookmarks)** — Categorized, tagged, and searchable reading queue with read/favorite states.
- **Whiteboard** — Freehand pen, highlighter, shapes, sticky notes, text annotations, and zoomable canvas documents.
- **Mini Tools** — 11 offline utilities built right in:
  - Calculator
  - World Clock (digital & analogue faces with solar terminator map across IANA timezones)
  - QR Code Generator (PNG & SVG export)
  - Password Generator & Strength Estimator
  - Unit Converter
  - Number Base Converter (bases 2–36, arbitrary-precision signed integers)
  - Markdown Editor & Live Safe HTML Preview (`.md` download)
  - JSON Formatter & Syntax Highlighter
  - XML Formatter & Syntax Highlighter
  - Regex Tester
  - Encoder / Hash / Crypto Toolkit (Base64, Base32, Hex, Base85, Base58, Binary, ASCII, URL, ROT13, Caesar, UTF-8, Morse, MD5, SHA-256, SHA-512, BLAKE3, AES-256-GCM)
- **Command Palette & Themes** — `Ctrl/Cmd + K` quick switcher, global search, and Light / Dark / System theme modes.
- **Installable PWA** — Built with `vite-plugin-pwa` for offline caching and standalone desktop/mobile installation.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS
- **State & Persistence**: Zustand, Dexie.js (IndexedDB), File System Access API, local Vite workspace middleware
- **Rich Text & Drag-and-Drop**: TipTap, `@dnd-kit/core`, `@dnd-kit/sortable`
- **Exports & Utilities**: `jsPDF`, `qrcode`, `lucide-react`, `@radix-ui/*`
- **Testing**: Vitest, Testing Library (`jsdom`), `fake-indexeddb`

---

## Getting Started

### Prerequisites

- **Node.js** 18+ and **npm**

### Install & Run

```bash
npm install
npm run dev
```

Open the local URL printed in your terminal (typically `http://localhost:5173`).

On Windows, you can also double-click `start-impstuff.bat` to install dependencies (if needed) and start the dev server automatically.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server with local disk workspace API |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run all Vitest unit & component tests once |
| `npm run test:watch` | Run Vitest in watch mode |

---

## Workspace Persistence

**impstuff** is local-first and supports three storage modes via the initial Workspace Gate or **Settings**:

1. **Default Laptop Folder** (`Documents/.impstuff`) — When running through `npm run dev` or `npm run preview`, the local Vite middleware (`server/workspacePlugin.ts`) reads and writes `impstuff-data.json` directly on disk and stores your selection in `~/.impstuff-workspace.json`.
2. **Custom Folder** — Paste any local directory path (via the local server) or pick a folder with the browser File System Access API (`Browse…`).
3. **Browser Storage (IndexedDB)** — Offline browser persistence powered by Dexie.js (`FocusHubDB`), plus manual JSON backup export/import in **Settings**.

> **Legacy Migration**: Both the server workspace plugin and browser folder loader automatically fall back to reading legacy `monojog-data.json` and `focushub-data.json` snapshots if `impstuff-data.json` is not present yet, and preserve existing IndexedDB (`FocusHubDB`) data.

---

## Keyboard Shortcuts

Press `?` anywhere outside an input field to view the shortcuts modal:

| Shortcut | Action |
| --- | --- |
| `Ctrl / Cmd + K` | Open Command Palette |
| `Q` | Jump to To-Do List & focus Quick Add |
| `N` | Create new Note |
| `M` | Create new Meeting Note |
| `P` | Start / Pause Pomodoro timer |
| `R` | Reset Pomodoro timer |
| `Shift + D` | Cycle theme (Light / Dark / System) |
| `?` | Toggle Keyboard Shortcuts modal |
| `Esc` | Close modals, menus, or Zen mode |

---

## Project Structure

```text
├── public/
│   ├── logo.png                    # App icon & favicon
│   ├── wordmark.png                # impstuff wordmark (UI & PDF header)
│   └── support-qr.jpg              # Developer support QR image
├── server/
│   └── workspacePlugin.ts          # Vite middleware for local disk workspace persistence
├── src/
│   ├── App.tsx                     # Root router, theme sync, & tab-title Pomodoro timer
│   ├── index.css                   # Tailwind base, theme variables, & Pomodoro keyframes
│   ├── types/models.ts             # TypeScript models for all modules
│   ├── storage/
│   │   ├── db.ts                   # Dexie.js IndexedDB schema
│   │   ├── repository.ts           # StorageRepository interface
│   │   ├── dexieRepository.ts      # IndexedDB repository + starter seed snapshot
│   │   └── laptopWorkspace.ts      # Local server + File System Access API sync layer
│   ├── store/
│   │   └── useAppStore.ts          # Unified Zustand store
│   ├── lib/
│   │   ├── ambientAudio.ts         # Offline Web Audio ambient soundscapes
│   │   ├── expensePdfReport.ts     # jsPDF monthly financial statement generator
│   │   ├── icsParser.ts            # .ics calendar event parser
│   │   ├── miniTools.ts            # Calculator, units, Markdown, JSON/XML, regex helpers
│   │   ├── noteMarkdown.ts         # TipTap JSON <-> Markdown & action-item extraction
│   │   ├── recurrence.ts           # Recurring task date calculator
│   │   ├── sound.ts                # Pomodoro completion chime
│   │   ├── taskParser.ts           # Natural-language task quick-add parser
│   │   ├── textCrypto.ts           # Encodings, hashes (MD5/SHA/BLAKE3), & AES-256-GCM
│   │   ├── timerEngine.ts          # Wall-clock Pomodoro timer math
│   │   ├── utils.ts                # Formatting, palettes, & class helpers
│   │   └── worldClock.ts           # IANA timezone & solar terminator calculations
│   ├── components/
│   │   ├── bookmarks/              # Read Later view
│   │   ├── calendar/               # Calendar & ICS import view
│   │   ├── countdowns/             # Countdowns view
│   │   ├── dashboard/              # Dashboard overview
│   │   ├── expenses/               # Expenses tracker & PDF export
│   │   ├── habits/                 # Habit tracker view
│   │   ├── journal/                # Daily journal view
│   │   ├── kanban/                 # Kanban boards & drag-and-drop
│   │   ├── layout/                 # AppShell, CommandPalette, WorkspaceGate, SupportModal
│   │   ├── notes/                  # Rich TipTap Meeting Notes
│   │   ├── quicknotes/             # Simple pinned Notes
│   │   ├── settings/               # Workspace storage, theme, & backup settings
│   │   ├── timer/                  # Water-fill Pomodoro timer & Zen mode
│   │   ├── todo/                   # To-Do list & TaskModal
│   │   ├── tools/                  # Mini Tools & ExtraMiniTools
│   │   ├── ui/                     # Reusable UI primitives
│   │   └── whiteboard/             # Drawing canvas & sticky notes
│   └── test/                       # Vitest unit & component test suite
├── index.html
├── package.json
├── tailwind.config.ts
├── vite.config.ts
└── start-impstuff.bat
```
