# 05 - Implementation Roadmap & Task Breakdown - Virtual Office AI

Date: 2026-11-28 | Version: v0.1 | Status: Review | Linked Architecture: [03-architecture.md](03-architecture.md)

## 1. Visual Delivery Roadmap (MVP v0.1 -> v0.2)

```mermaid
flowchart LR
    M1["M1: Bridge & Hooks<br/>(Hari 1-3)<br/>FR-001, FR-002, FR-008"] --> M2["M2: 2D Office Canvas<br/>(Hari 4-7)<br/>FR-003, FR-004"]
    M2 --> M3["M3: Hybrid Orchestrator & Roles<br/>(Hari 8-11)<br/>FR-005, FR-006, FR-007"]
    M3 --> M4["M4: QA, Security & Dogfood<br/>(Hari 12-14)<br/>TC-001..TC-006"]
    M4 --> P1["P1 (v0.2): Role Editor, Handoff Walk,<br/>Replay & Multi-CLI Adapter<br/>FR-009..FR-012"]
```

## 2. Detailed Milestone & Actionable Task List

### Milestone 1: Realtime Bridge, Hook Forwarder & Secret Redactor (Hari 1-3 `[Estimate]`) - **DONE**
- **Goal**: Event dari terminal `agy` mengalir ke Bridge Server dan disiarkan ke WebSocket client dengan overhead hook `< 150ms` (fail-open).
- **Tasks**:
  - [x] **T-101**: Inisialisasi monorepo TypeScript ringan (`packages/shared`, `packages/server`, `packages/web`) + `package.json` workspaces.
  - [x] **T-102**: Definisikan shared types (`OfficeEvent`, `RoleProfile`, `AgentRuntimeState`, `TaskRun`) di `packages/shared/src/types.ts`.
  - [x] **T-103**: Bangun Bridge Server (`127.0.0.1:4173`) dengan endpoint `POST /api/v1/hooks/agy`, `GET /api/v1/office/state`, dan `WS /ws/office` (termasuk Origin guard).
  - [x] **T-104**: Implementasikan **Secret Redaction Middleware** (`FR-008`) & NDJSON event logger di `.vo-data/`.
  - [x] **T-105**: Buat script `scripts/vo-hook.mjs` (timeout `120ms`, fail-open) dan contoh konfigurasi `.agents/hooks.json`.
  - [x] **T-106**: Uji validasi `A1` & `TC-001`, `TC-005`, `TC-006` (benchmark latensi hook + fault injection saat server mati + redaksi secret).

### Milestone 2: 2D Virtual Office Canvas & Character Engine (Hari 4-7 `[Estimate]`) - **DONE**
- **Goal**: Peta kantor 2D hidup di browser pada `60 FPS` bergaya Pixel Art Top-Down RPG + karakter 4-arah dengan Y-sorting & A* pathfinding.
- **Tasks**:
  - [x] **T-201**: Buat layout 5 zona kantor (*Executive Owner*, *PM Hub*, *Engineering Bay FE/BE*, *QA Lab*, *Pantry/Meeting Lounge*) + Rak Server interaktif.
  - [x] **T-202**: Implementasikan **Pixel Art Office Background & Theme Engine** (*Warm Oak*, *Cyber*, *Matcha* + Mode Siang/Malam + jendela hidup).
  - [x] **T-203**: Bangun **HTML5 Canvas 2D Engine** fullscreen edge-to-edge, *Y-sorting*, *Cinematic Camera* (zoom/pan/follow), dan hit-testing presisi.
  - [x] **T-204**: Bangun **4-Direction Pixel Character Renderer** + *Idle Life* (coffee break, small-talk, inspeksi rak server) + *Office Cat (Mochi)*.
  - [x] **T-205**: Hubungkan Canvas Engine ke WebSocket client dengan auto-reconnect backoff & state snapshot sync (`EC-005`).
  - [x] **T-206**: Uji `TC-002` & `TC-003` + hybrid Web Audio Lo-Fi Synth & Micro SFX.

### Milestone 3: Hybrid Orchestrator, Role Skills & Control UI (Hari 8-11 `[Estimate]`) - **DONE**
- **Goal**: Pengguna dapat mengklik karakter role di kantor, menugaskan pekerjaan ke `agy -p --output-format stream-json`, melatih SOP, dan memantau proses di Rak Server.
- **Tasks**:
  - [x] **T-301**: Buat `office/roles.json` dan 5 file **Role Skill** bawaan (`vo-role-owner`, `pm`, `frontend`, `backend`, `qa`).
  - [x] **T-302**: Bangun **Orchestrator Process Manager** (`POST /api/v1/tasks`, `cancel`, idempotency, streaming `text_delta` & token `usage`, cleanup PID).
  - [x] **T-303**: Bangun **Floating Game-HUD**, **Character Command Card** (Task + Live Output + Files Changed + Train SOP), **Hire Role**, & **Server Rack Console** (+ port `4174`).
  - [x] **T-304**: Bangun **Team Mission Pipeline** (`POST /api/v1/missions/plan` 0-token & `execute` dengan Human-in-the-Loop).
  - [x] **T-305**: Implementasikan **Physical Walk & Flying Task Ticket Handoff** antar-meja.

### Milestone 4: QA Verification, Polish & Local Dogfooding (Hari 12-14 `[Estimate]`) - **IN PROGRESS**
- **Goal**: Seluruh kriteria uji `TC-001` sampai `TC-006` lulus, 1 perintah startup (`npm run office`), siap dipakai harian di lokal.
- **Tasks**:
  - [x] **T-401**: Jalankan pengujian otomatis (`npm run test:m1`, `typecheck`, `build`) + verifikasi keamanan lokal (`127.0.0.1`, Origin check, secret redaction, path traversal).
  - [x] **T-402**: Tambahkan opsi *Reduced Motion* & navigasi keyboard (`Esc` close modals) pada seluruh panel UI (`NFR-006`).
  - [x] **T-403**: Sediakan perintah 1-klik startup (`npm run office`) & installer lintas proyek (`npm run vo:install -- <dir>`) + `README.md`.
  - [ ] **T-404**: Dogfooding nyata di workspace lokal pada 5 tugas lintas role (`Owner -> PM -> FE/BE -> QA`) dan catat hasil evaluasi asumsi `A3`.

## 3. Definition of Done (MVP v0.1)
1. Kedua mode (**Observer** dari terminal `agy` + **Orchestrator** dari Web UI) bekerja bersamaan tanpa konflik.
2. Semua 5 role bawaan memiliki `SKILL.md` aktif dan tampil dengan animasi state yang akurat di kantor 2D (`>= 50 FPS`).
3. Seluruh test `TC-001`–`TC-006` lulus, hook *fail-open* terverifikasi `< 150ms`, dan tidak ada kebocoran secret ke browser.
4. `assets/ModernOffice2DProps_v1.0/` terlindungi di `.gitignore` sebelum repositori dipublikasikan.
