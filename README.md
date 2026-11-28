<p align="center">
  <img src="assets/virtual-office-logo.svg" alt="Virtual Office AI Logo" width="520" />
</p>

# Virtual Office AI

**English** | [Bahasa Indonesia](README.id.md) | [简体中文](README.zh.md)

A **local-first, realtime 2D Pixel Art Virtual Office & Multi-Agent Role Orchestrator** for **Antigravity CLI (`agy`)** — with built-in Multi-CLI adapters for **Claude Code**, **Codex**, and **Gemini CLI**.

Watch your AI team (**Owner**, **Project Manager**, **Frontend**, **Backend**, **QA**, plus any custom roles you hire) work, walk between desks, hand off task tickets, and stream formatted outputs inside a full-bleed interactive pixel office — with **0 extra LLM tokens** in Observer Mode.

> **Interactive In-App Guide**: Click **`? Guide`** in the top-right HUD of the office, or read [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

---

## Key Features (v0.5)

- **CLI-Simple Spotlight Command Bar + Ordered Work Timeline**:
  - Type 1 prompt in the bottom command bar and press **`Enter`** — just like `agy` CLI.
  - Choose **`★ Tim Urut (PM → BE → FE → QA)`** to automatically run a sequential multi-role pipeline (each role receives the previous step's summary with zero concurrency race conditions) or pick a single role.
  - Unified right-side **Work Timeline Panel** displays a visual stepper (`PM → BACKEND → FRONTEND → QA`), chronological cards (`#1 -> #2 -> #3 -> #4`), rich Markdown outputs (`Copy` / `Expand ↗`), files changed, and token usage.
- **Fullscreen Living Pixel Office (`100vw x 100vh`)**:
  - Edge-to-edge top-down RPG office with 5 department zones (*Executive Owner*, *PM Hub*, *Pantry & Coffee*, *Engineering Bay*, *QA Lab*).
  - **3 Interior Themes**: *Warm Oak (Cozy)*, *Cyber (Neon)*, and *Matcha (Pastel)* + **Day / Night Mode** (drifting clouds & sunbeams by day; twinkling stars, window rain, & monitor glow by night).
  - **Cinematic Camera**: Scroll to zoom, drag to pan, and **`FOLLOW CAM`** to smoothly track any walking agent.
  - **Zero-Token Office Life**: 4-direction pixel characters with *A\* pathfinding*, physical handoff walks with flying `TASK` tickets, *idle coffee breaks*, role-aware pantry/meeting small-talk, realtime wall clock, live Kanban whiteboard, TV activity pulse, and an interactive office cat (**Mochi**).
- **Interactive Pixel Server Rack & Dedicated Monitor**:
  - Click the physical **Server Rack** inside the office (or open `http://127.0.0.1:4174/`) to inspect running tasks, live duration, PID, **Token Usage**, *files touched*, rich Markdown output (`Copy` / `Expand ↗`), and instant **Cancel**.
- **Session Replay (`FR-011`, 0 Token)**:
  - Open the **`SESSION REPLAY`** tab in the Server Rack to scrub through `.vo-data/events-*.ndjson` logs or replay past work sessions directly inside the 2D office at `1x / 2x / 4x`.
- **Token-Efficient Hybrid Orchestration**:
  - **Observer Mode (0 Token)**: `.agents/hooks.json` -> `scripts/vo-hook.mjs` (`120ms` hard timeout, *fail-open*, zero prompt injection) -> Bridge Server (`127.0.0.1:4173`) -> WebSocket `/ws/office`.
  - **Orchestrator Mode**: Dispatch role-scoped tasks via `agy -p --output-format stream-json --effort <low|medium|high>` backed by compact SOP skills (`.agents/skills/vo-role-*/SKILL.md`).
  - **Role Trainer & Hire UI**: Edit any role's `SKILL.md` or hire new roles (`DevOps`, `Designer`, `Security`, etc.) right from the floating HUD.
  - **Team Mission Pipeline (Human-in-the-Loop)**: Turn 1 goal into a 0-token multi-role draft plan -> review/edit -> **Approve & Dispatch**.
- **Hybrid Cozy Audio**:
  - Built-in **Web Audio Lo-Fi Synth** (adaptive Day/Night chords + soft night rain), toggleable **Micro SFX**, and local **Custom MP3 Player** (`assets/audio/`).
- **Local-First Security**:
  - Strict `127.0.0.1` binding, WebSocket Origin validation (anti-CSWSH), path-traversal guards, and automatic **Secret Redaction** (`API_KEY`, `Bearer`, `sk-*`, `ghp_*`, `.env` -> `[REDACTED]`).

---

## Prerequisites

- **Node.js** `v20+` (verified on `v24.16.0`)
- **Antigravity CLI (`agy`)** `v1.5.18+` in `PATH`

---

## Setup & Quick Start

### 1. Clone & Verify Prerequisites
```bash
git clone https://github.com/AlulCode45/VirtualOfficeAI.git
cd VirtualOfficeAI

node -v          # Requires Node.js v20+
agy --version    # Requires Antigravity CLI (agy) in PATH
```

### 2. Install & Launch (1 Command)
```bash
npm install
npm run office
```

Starts all local services together (press `Ctrl+C` once to stop everything cleanly):

| Service | Local URL |
|---|---|
| **Virtual Office 2D HQ** | `http://127.0.0.1:5173/` |
| **Live Task Monitor Server** | `http://127.0.0.1:4174/` |
| **Bridge & Orchestrator API** | `http://127.0.0.1:4173` |

### 3. Optional Configuration (Environment Variables & Custom Audio)

| Variable | Default | Description |
|---|---|---|
| `VO_PORT` | `4173` | Local Bridge & WebSocket server port |
| `VO_MONITOR_PORT` | `4174` | Dedicated Live Task Monitor server port |
| `VO_WORKSPACE_ROOT` | Current repo | Target project workspace for agent orchestration |
| `VO_HOOK_TIMEOUT_MS` | `120` | Hard fail-open timeout for `scripts/vo-hook.mjs` |

- **Run against another project directly**:
  ```bash
  node scripts/start-office.mjs --workspace /path/to/your-project
  ```
- **Custom local MP3 playlist (optional)**:
  ```bash
  mkdir -p assets/audio
  # Drop your .mp3 / .ogg / .wav files into assets/audio/ (auto-ignored by Git)
  ```

---

## Tutorial: Using Virtual Office AI on Any New Project (1 Command)

You **do not** need to clone `VirtualOfficeAI` into every project. Keep `VirtualOfficeAI` in one folder and point it at any new or existing project directory:

```bash
cd VirtualOfficeAI
node scripts/start-office.mjs --workspace /path/to/your-new-project
```

What happens automatically:
1. If `/path/to/your-new-project` does not exist yet, it is created automatically.
2. `.agents/hooks.json` and the 5 `vo-role-*` skills are auto-installed into that project (preserving any existing hooks).
3. All 3 local services start together — open **`http://127.0.0.1:5173/`**.
4. In the bottom **Spotlight Command Bar**, keep **`★ Tim Urut (PM → BE → FE → QA)`** selected (or pick a single role), type your goal (e.g., *"Build a simple POS API and UI"*), and press **`Enter`**.
5. Follow the ordered steps (`#1 PM → #2 Backend → #3 Frontend → #4 QA`) and read full Markdown outputs in the right-side **Work Timeline Panel**.

*(For Claude Code or multi-CLI hook setup in another project, you can also run `npm run vo:install -- /path/to/your-project --cli all`.)*

Universal hook ingestion endpoint for custom CLIs (`agy`, `claude`, `codex`, `gemini`, `generic`):
```text
POST http://127.0.0.1:4173/api/v1/hooks/:cli
```

---

## Directory Structure

```text
VirtualOfficeAI/
├── assets/
│   └── virtual-office-logo.svg  # Project emblem & banner logo
├── docs/
│   └── USER_GUIDE.md            # Detailed Indonesian user guide
├── packages/
│   ├── shared/                  # Shared types, Secret Redactor, 0-token Mapper, & CLI Adapters
│   ├── server/                  # Bridge Server (4173), Orchestrator, Replay API, & Monitor (4174)
│   └── web/                     # Fullscreen Pixel Canvas 2D, Floating HUD, Reader, & Lo-Fi Audio
├── office/
│   ├── roles.json               # 5 default roles + custom hired roles
│   └── map.json                 # Office zone & layout metadata
├── scripts/
│   ├── vo-hook.mjs              # Fail-open hook forwarder (120ms timeout, 0 token)
│   ├── start-office.mjs         # 1-command launcher (npm run office)
│   └── vo-install.mjs           # Cross-project installer (npm run vo:install)
└── .agents/
    ├── hooks.json               # Antigravity lifecycle observer hooks
    └── skills/vo-role-*         # Role SOPs (owner, pm, frontend, backend, qa)
```

---

## Development & Tests

```bash
npm run typecheck   # TypeScript check across shared, server, and web
npm run build       # Production build for all workspaces
npm run test:m1     # Integration & security tests (hooks, redaction, CSWSH, roles, replay, multi-CLI)
```

---

## Privacy & Asset Licensing

- Local audio files (`assets/audio/*.mp3|wav|ogg`), runtime logs (`.vo-data/`), and third-party commercial asset packs (`assets/ModernOffice2DProps_v1.0/`) are excluded via `.gitignore`.
