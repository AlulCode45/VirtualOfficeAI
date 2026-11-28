# 03 - System Architecture & Technical Feasibility - Virtual Office AI

Date: 2026-11-28 | Version: v0.1 | Status: Review | Linked PRD: [PRD.md](PRD.md) | ADR: [ADR-001](decisions/ADR-001-tech-stack.md)

## 1. Architectural Overview (Local-First Hybrid)

**Virtual Office AI** dirancang sebagai aplikasi *local-first* yang berjalan di `127.0.0.1` dengan tiga lapisan utama:
1. **Antigravity Integration Layer**: Menangkap aktivitas `agy` secara realtime lewat **Lifecycle Hooks** (`.agents/hooks.json`), **Transcript Watcher** (`transcript.jsonl`), dan **Orchestrator Runner** (`agy -p --output-format stream-json`).
2. **Local Bridge & Orchestration Server (Node.js + TypeScript)**: Menormalisasi seluruh event ke skema tunggal `OfficeEvent`, menjalankan **Secret Redaction Middleware**, mengelola antrean & lifecycle proses anak `agy`, menyimpan riwayat sesi lokal (NDJSON), dan menyiarkan state via WebSocket.
3. **2D Virtual Office Web App (React + Vite + HTML5 Canvas 2D)**: Merender ruang kantor prosedural, 54 props dari `ModernOffice2DProps_v1.0` (dengan fallback SVG jika pack tidak ada), karakter 2D *flat cartoon* dengan *Y-sorting*, serta panel kontrol (Inspector Drawer, Task Dispatch, Role Manager, Live Activity Feed).

```mermaid
flowchart TB
    subgraph LocalMachine["Local Developer Machine (127.0.0.1)"]
        subgraph AGY["Antigravity CLI Ecosystem (agy v1.5.18)"]
            TERM["Terminal agy Session (Observer)"]
            HOOK["Hook Forwarder (.agents/hooks.json, timeout <= 120ms)"]
            TRANS["transcript.jsonl Watcher (Fallback / Subagent)"]
            SPAWN["Managed agy -p --output-format stream-json (Orchestrator)"]
        end

        subgraph Bridge["Local Bridge Server (Node.js v24 + TypeScript)"]
            INGEST["HTTP Ingest API (/api/v1/hooks/agy)"]
            REDACT["Secret Redaction & Event Normalizer"]
            ORCH["Role Task Queue & Process Manager"]
            STORE["In-Memory State + Local NDJSON Event Log"]
            WS["WebSocket Hub (/ws/office)"]
            ROLES["Role Skill Loader (.agents/skills/vo-role-*/SKILL.md)"]
        end

        subgraph WebUI["Web 2D Virtual Office (React + Vite + Canvas 2D)"]
            CANVAS["2D Office Renderer (60 FPS, Y-Sorting, Atlas Props + Characters)"]
            INSPECT["Agent Inspector Drawer & Live Activity Feed"]
            DISPATCH["Task Dispatch & Role Manager UI"]
        end
    end

    TERM --> HOOK
    TERM --> TRANS
    HOOK -- "HTTP POST (fail-open)" --> INGEST
    TRANS -- "Tail NDJSON" --> REDACT
    INGEST --> REDACT
    ORCH -- "Spawn & Stream NDJSON" --> SPAWN
    SPAWN -- "stdout/stderr" --> REDACT
    ROLES --> ORCH
    REDACT --> STORE
    STORE --> WS
    WS -- "Realtime Push (< 250ms)" --> CANVAS
    WS --> INSPECT
    DISPATCH -- "REST API (/api/v1/tasks, /roles)" --> ORCH
    DISPATCH --> ROLES
```

## 2. Verified Local Environment & Recommended Tech Stack

Hasil verifikasi environment lokal pada `2026-11-28` `[Verified]`:
- **Node.js**: `v24.16.0` | **npm**: `11.13.0` | **Bun**: `1.3.8` | **Python**: `3.15.2` | **Antigravity CLI (`agy`)**: `1.5.18`.

### Stack Pilihan (Detail perbandingan di [ADR-001](decisions/ADR-001-tech-stack.md))

| Layer | Pilihan MVP | Alasan Utama | Risiko & Alternatif |
|---|---|---|---|
| **Monorepo / Bahasa** | TypeScript (Node.js v24) | 1 bahasa end-to-end; kontrak tipe `OfficeEvent` & `RoleProfile` dipakai bersama antara Bridge & Web UI tanpa duplikasi skema | Alternatif: Python FastAPI + TS Frontend (butuh sinkronisasi skema ganda) |
| **Bridge Server** | Node.js HTTP + Fastify (atau Hono) + `ws` | Ringan, native async child-process streaming (`spawn`), latensi sub-10ms lokal, zero external DB server | Alternatif: Bun serve native |
| **Frontend UI** | React 19 + Vite + Tailwind CSS | Cepat untuk panel interaktif (Inspector Drawer, Task Modal, Role Editor) dan HMR cepat | Alternatif: Svelte / Vanilla |
| **2D Office Renderer** | Custom HTML5 Canvas 2D Engine (TypeScript) | Kontrol penuh atas `modern_office_props_tilesheet_packed.json`, *Y-sorting* bottom-center, kamera pan/zoom, dan karakter prosedural 2D *flat cartoon* tanpa bloat bundle game engine | Alternatif: PixiJS v8 (bisa di-upgrade di P1 jika butuh WebGL shader/lighting) |
| **Persistence Lokal** | File JSON (`office/roles.json`, `office/map.json`) + NDJSON log (`.vo-data/events-YYYY-MM-DD.ndjson`) | Transparan, mudah di-debug, zero native compilation, siap untuk fitur *Session Replay* (`FR-011`) | Alternatif: `node:sqlite` jika query riwayat kompleks di P1 |
| **Hook Forwarder** | Script ringan Node/Python (`scripts/vo-hook.mjs`) | Berjalan `< 50ms` dengan `AbortSignal.timeout(120)` dan *fail-open* | Wajib lulus uji `TC-005` agar tidak pernah memblokir `agy` |

## 3. Core Subsystems & Design Patterns

### 3.1 Dual-Source Event Ingestion & Role Attribution (`OQ-002`)
Karena aktivitas `agy` bisa berasal dari Web UI (**Orchestrator**) maupun terminal langsung (**Observer**), Bridge Server menerapkan aturan pemetaan peran berurutan:
1. **Explicit Orchestrator Mapping**: Jika sesi dimulai oleh `POST /api/v1/tasks`, `conversationId` atau `taskId` otomatis terikat ke `roleId` yang dipilih (`owner`, `pm`, `frontend`, `backend`, `qa`).
2. **Skill / Role Marker Detection**: Jika sesi berasal dari terminal, Bridge memeriksa `lastUserInput`, nama skill aktif (`vo-role-<id>`), atau tag `[role:backend]` pada payload hook/transcript.
3. **Subagent Attribution**: Ketika `invoke_subagent` terdeteksi di `PreToolUse`, Bridge mengekstrak `Role` / `TypeName` dari `toolCall.args` dan memetakannya ke role terdekat atau ke slot **Dynamic Guest Agent** di area *Meeting Table*.
4. **Default Fallback**: Sesi terminal umum tanpa penanda role dipetakan ke meja **Owner / Lead** agar tetap terlihat aktif bekerja di kantor.

### 3.2 2D Canvas Rendering Pipeline & Asset Abstraction (`OQ-003`)
Untuk menghormati lisensi [`ModernOffice2DProps_v1.0/Documentation/LICENSE.txt`](../../assets/ModernOffice2DProps_v1.0/Documentation/LICENSE.txt) `[Verified]` sekaligus menjaga kualitas visual:
- **Asset Loader Modular**: Bridge menyajikan folder `assets/ModernOffice2DProps_v1.0/` melalui endpoint lokal `/assets/office-props/*` jika tersedia secara lokal. Jika dijalankan di mesin lain tanpa pack komersial tersebut, renderer otomatis beralih ke **Built-in Procedural SVG/Canvas Props** dengan dimensi dan *anchor* yang sama.
- **Layering & Depth Sorting (Y-Sorting)**:
  1. `Layer 0 (Floor & Walls)`: Lantai kayu/ubin matte hangat, dinding atas 2.5D, karpet zona departemen (*Executive*, *PM Hub*, *Engineering Bay*, *QA Lab*, *Meeting Lounge*).
  2. `Layer 1 (Depth-Sorted Entities)`: Gabungan seluruh props furnitur & karakter agent, diurutkan setiap frame berdasarkan `entity.y` (*bottom-center anchor*) sehingga karakter bisa berjalan di depan maupun di belakang meja secara natural.
  3. `Layer 2 (Overlays & HUD)`: *Speech bubbles* ringkas, indikator status (`Thinking ...`, ikon `!` error, ikon `?` approval), garis animasi handoff antar-meja, dan tooltip hover.

### 3.3 Orchestrator Security & Execution Mode (`OQ-004`)
- **Default Execution Mode**: Saat Bridge mengeksekusi `agy -p` dari Web UI, mode default disarankan menggunakan `--mode accept-edits` (atau `--mode plan` untuk role `Owner` / `Project Manager` yang hanya merencanakan), **bukan** `--dangerously-skip-permissions`, agar perintah destruktif tetap aman dan terkendali.
- **Local-Only Guard**: Server bind ketat ke `127.0.0.1` (default port `4173`), memeriksa header `Origin` pada koneksi WebSocket (`http://127.0.0.1:*` / `http://localhost:*`), dan membatasi path file role hanya di dalam workspace aktif.

### 3.4 Token-Efficiency & Zero-Overhead Design (`NFR-007`)
Agar Virtual Office AI **tidak membebani kuota token `agy` yang ada**, arsitektur mengunci 5 prinsip hemat token:
1. **Zero LLM Calls untuk Visualisasi (Observer Mode = 0 Token Ekstra)**: Seluruh pemetaan status animasi (`thinking`, `reading`, `typing`, `talking`, `error`, `done`) dan teks *speech bubble* (`"Edit bridge.ts"`, `"Run npm test"`) dihitung **100% deterministik di kode lokal** (switch/regex pada `toolCall.name` dan basename file). Tidak ada panggilan LLM untuk merangkum atau memberi narasi animasi.
2. **Zero Prompt Injection pada Hook Observer**: Script `vo-hook.mjs` hanya mengembalikan `{}` / `{"decision":"allow"}` tanpa `injectSteps` atau `systemMessage` tambahan, sehingga ukuran konteks sesi `agy` di terminal tidak bertambah sedikit pun (`0 token overhead`) `[Verified]` (berdasarkan kontrak hook di `agy-customizations/docs/hooks.md`).
3. **Tiered Model & Effort Routing per Role**: Setiap role di `office/roles.json` dikonfigurasi dengan `--model` dan `--effort` sesuai kebutuhan (`agy --help` v1.5.18 `[Verified]`):
   - `PM` & `QA` (triage, checklist, eksekusi test): default model ringan (`flash` / `auto`) + `--effort low` atau `medium`.
   - `Frontend` & `Backend` (implementasi kode): default `auto` + `--effort medium` (naik ke `high` hanya bila user memilihnya secara eksplisit).
   - `Owner` (review/keputusan): hanya berjalan *on-demand*, tidak pernah aktif di background.
4. **Compact Role Skills (`<= 500 token` per role)**: Setiap `.agents/skills/vo-role-<id>/SKILL.md` ditulis padat dalam bentuk bullet SOP dan hanya dimuat untuk 1 role yang sedang ditugaskan (tidak menggabungkan seluruh 5 SOP ke dalam satu prompt).
5. **No Runaway Auto-Chaining & Hard Timeout**: Tidak ada loop obrolan otomatis antar-agent tanpa batas. Setiap `TaskRun` memiliki batas `--print-timeout` (default `180s`–`300s`) dan tombol **Cancel** instan. Handoff berantai (P1) mensyaratkan persetujuan user (*human-in-the-loop*) atau batas kedalaman maksimal `maxHandoffDepth = 2`, dan hanya meneruskan ringkasan hasil terstruktur (bukan transkrip penuh).

## 4. Sequence Diagram: Hook Fail-Open & Multi-Agent Handoff

```mermaid
sequenceDiagram
    participant AGY as agy CLI (Terminal / Child)
    participant HK as vo-hook.mjs (Timeout 120ms)
    participant BR as Bridge Server (127.0.0.1:4173)
    participant UI as 2D Office Canvas

    AGY->>HK: stdin JSON (PreToolUse: invoke_subagent role="QA")
    HK->>BR: POST /api/v1/hooks/agy (timeout 120ms)
    alt Bridge Server Aktif
        BR->>BR: Redact Secrets + Map to OfficeEvent (handoff -> qa)
        BR-->>HK: 202 Accepted (dalam ~15ms)
        BR-->>UI: WS broadcast (pm: talking, qa: thinking, handoff line)
        HK-->>AGY: stdout {"decision": "allow"}
    else Bridge Server Mati / Timeout
        HK->>HK: Abort pada 120ms (fail-open)
        HK-->>AGY: stdout {"decision": "allow"}
    end
```

## 5. Build vs Buy / Reuse Triage (Tech Feasibility)

| Capability | Pilihan | Setup Time | Biaya Bulanan | Lock-in Risk | Catatan |
|---|---|---|---|---|---|
| **AI Agent Execution** | **Reuse** Antigravity CLI (`agy`) | `0.5 hari` `[Estimate]` | `Rp 0` (pakai kuota/langganan `agy` lokal user) | Rendah (adapter terpisah) | Tidak membangun LLM agent loop sendiri |
| **Office Props Artwork** | **Reuse** `ModernOffice2DProps_v1.0` + Fallback SVG | `0.5 hari` `[Estimate]` | `Rp 0` (sudah dimiliki lokal) | Rendah (abstraksi atlas) | Pack komersial wajib di-`.gitignore` jika repo dibuka publik |
| **2D Character Sprites** | **Build** Procedural Canvas/SVG 2D *flat cartoon* | `2 hari` `[Estimate]` | `Rp 0` | Nol | Mudah disesuaikan warna/aksesoris per role (headset QA, kaca mata PM, dll.) |
| **Realtime Bridge & UI** | **Build** Node.js TS + React Vite + Canvas 2D | `5-7 hari` `[Estimate]` | `Rp 0` (local-only) | Nol | Total kontrol atas UX & performa 60 FPS |

## 6. Engineering Effort & Infrastructure Cost Estimate

### Estimasi Upaya Engineering (1 Solo Developer / Dibantu Coding Agent)

| Modul / Milestone | Linked FR | T-Shirt | Optimistic (Hari) | Pessimistic (Hari) | Evidence Tag |
|---|---|---|---|---|---|
| **M1**: Bridge Server, Hook Forwarder, Secret Redactor, & Event Bus | FR-001, FR-002, FR-008 | M | 1.5 | 2.5 | `[Estimate]` |
| **M2**: 2D Office Canvas Engine (54 Props Loader, Map JSON, Y-Sorting, Karakter 5 Role) | FR-003, FR-004 | L | 2.5 | 4.0 | `[Estimate]` |
| **M3**: Hybrid Orchestrator (`agy -p stream-json`), Role Skills (`SKILL.md`), & Inspector UI | FR-005, FR-006, FR-007 | L | 2.5 | 4.0 | `[Estimate]` |
| **M4**: QA Integration Tests (`TC-001`–`TC-006`), Polish Animasi, & Local Dogfooding | NFR-001–006 | M | 1.5 | 2.5 | `[Estimate]` |
| **Buffer Integrasi & Debugging (25%)** | All | - | 2.0 | 3.0 | `[Estimate]` |
| **Total MVP v0.1** | **8 P0 FRs** | **XL** | **10.0 hari** | **16.0 hari** | `[Estimate]` |

### Estimasi Biaya Infrastruktur & Operasional (COGS)
- **Monthly Fixed Infra**: `Rp 0 / bulan` `[Verified]` (100% lokal di mesin developer, tanpa server cloud atau database berbayar).
- **Unit Variable Tech Cost**: `Rp 0` biaya platform tambahan; konsumsi token LLM mengikuti akun/kuota `agy` yang sudah digunakan developer `[Assumption]`.
- **Upfront Build CAPEX**: `Rp 0` biaya lisensi baru (menggunakan runtime open-source yang sudah terpasang + aset `ModernOffice2DProps_v1.0` yang sudah dimiliki) `[Verified]`.

## 7. Baseline Security & Reliability Checklist

- [ ] **Localhost-only binding**: HTTP & WebSocket server hanya listen di `127.0.0.1`.
- [ ] **WebSocket Origin check**: Tolak koneksi dari origin selain `localhost` / `127.0.0.1` untuk mencegah *Cross-Site WebSocket Hijacking (CSWSH)*.
- [ ] **Secret Redaction**: Regex & key-based masking untuk `API_KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `Bearer ...`, dan isi file `.env` sebelum broadcast/logging.
- [ ] **Process Hygiene**: Catat seluruh PID child process `agy` yang di-spawn; lakukan graceful shutdown (`SIGTERM` -> `SIGKILL` setelah `5s`) saat Bridge Server berhenti agar tidak ada proses yatim.
- [ ] **Hook Fail-Open Guarantee**: Timeout keras `<= 120ms` pada script hook agar `agy` tidak pernah terganggu.
- [ ] **Asset License Hygiene**: Tambahkan `assets/ModernOffice2DProps_v1.0/` ke `.gitignore` sebelum repositori kode dipublikasikan ke remote publik.
