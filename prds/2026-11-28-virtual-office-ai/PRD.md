# Product Requirements Document (PRD) - Virtual Office AI

Date: 2026-11-28 | Version: v0.2 | Status: Review | Owner: Founder / Solo Builder | Target Release: MVP v0.1 (Local `agy`) | Track: tech | Confidentiality: Local-only

**Recommendation**: Bangun **Virtual Office AI** sebagai alat *local-first* (Hybrid Observer + Orchestrator) untuk developer pengguna **Antigravity CLI (`agy`)** agar aktivitas multi-agent (Owner, Project Manager, Frontend, Backend, QA) terlihat secara realtime di ruang kantor 2D interaktif menggunakan 54 props [`ModernOffice2DProps_v1.0`](../../assets/ModernOffice2DProps_v1.0/Documentation/README.md), dengan memprioritaskan cakupan `P0` terlebih dahulu sebelum memperluas ke ekosistem CLI lain (Claude Code / Codex) pada fase `P1`.

<!-- kpi-grid -->
Target Release | MVP v0.1 (Local agy) | 2-3 Minggu (4 Milestone) |
Primary Metric | Event-to-Canvas Latency | p95 < 250ms (Realtime) | good
P0 Scope | 8 FRs / 5 Stories | 5 Default Roles + Hybrid agy |
Top Risk | Hook Sync Blocking | Timeout < 150ms + Async Queue | warn
<!-- /kpi-grid -->

## 1. Problem Statement & Context

Saat menjalankan alur kerja multi-agent di terminal CLI seperti Antigravity (`agy`), developer menghadapi masalah visibilitas dan kontrol mental: semua proses berpikir, pemanggilan tool (`read_file`, `edit_file`, `run_command`), delegasi subagent, dan error hanya muncul sebagai aliran teks panjang di terminal. Akibatnya, sulit memahami secara sekilas *siapa sedang mengerjakan apa*, *agent mana yang sedang menunggu persetujuan atau macet*, serta bagaimana alur handoff antar-peran (misalnya dari Project Manager ke Backend/Frontend lalu ke QA).

- **Current Pain**: Developer kehilangan gambaran menyeluruh (*situational awareness*) saat menjalankan 2–5 agent paralel di terminal, menghabiskan waktu ekstra menggulir log teks untuk mengecek progres, dan tidak punya antarmuka visual yang intuitif untuk menugaskan pekerjaan spesifik per peran `[Assumption]`.
- **Affected Users**: Solo developer, tech lead, dan pengguna aktif CLI coding agent lokal (dimulai dari pengguna `agy` v1.5.18 `[Verified]` (accessed 2026-11-28) di macOS/Linux, lalu komunitas open-source multi-agent) `[Assumption]`.
- **Verified Local Capabilities**:
  - `agy` v1.5.18 terpasang lokal dan mendukung `--output-format stream-json`, `--input-format stream-json`, `--agent`, `--conversation`, `--model`, `--effort`, serta subcommand `acp` `[Verified]` (accessed 2026-11-28, output `agy --help`).
  - Antigravity menyediakan Lifecycle Hooks (`.agents/hooks.json`) dengan event `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation`, dan `Stop`, yang mengirim payload JSON (termasuk `conversationId`, `transcriptPath`, `toolCall`, `stepIdx`, `error`) lewat `stdin` `[Verified]` (accessed 2026-11-28, dokumentasi built-in `agy-customizations/docs/hooks.md`).
  - Pack aset lokal `assets/ModernOffice2DProps_v1.0` menyediakan **54 PNG props transparan** bergaya *2D flat cartoon (top-down three-quarter)* + JSON tilesheet/atlas, namun **belum menyertakan karakter animasi serta dinding/lantai** `[Verified]` (accessed 2026-11-28, `assets/ModernOffice2DProps_v1.0/Documentation/README.md`).
- **Evidence / Links**: Seluruh asumsi utama dan rencana validasinya dicatat di [Assumption Register](13-assumption-register.md).

## 2. Goals, Non-Goals & Success Metrics

### Goals
- **G-01 (Realtime Visual Observability)**: Memvisualisasikan aktivitas `agy` yang berjalan di terminal maupun yang dipicu dari web secara realtime di peta kantor 2D (status `idle`, `thinking`, `typing`, `walking`, `talking`, `waiting_approval`, `error`, `done`) dengan latensi di bawah `250ms` `[Estimate]`.
- **G-02 (Role-Based Agent Training & Skills)**: Menyediakan sistem definisi peran (*Role Skill Profile*) yang terstruktur untuk minimal **5 peran bawaan** (`Owner`, `Project Manager`, `Frontend Engineer`, `Backend Engineer`, `QA Engineer`) sehingga setiap agent memiliki SOP, batasan tugas, lokasi meja di kantor, dan aturan handoff yang jelas.
- **G-03 (Hybrid Local Orchestration)**: Memungkinkan pengguna menugaskan pekerjaan langsung dari UI kantor 2D (klik meja/karakter atau *Task Board*) untuk menjalankan sesi `agy` di latar belakang, sembari tetap memantau sesi `agy` yang dijalankan manual dari terminal.
- **G-04 (Cohesive 2D Office Experience)**: Memadukan 54 props `ModernOffice2DProps_v1.0` dengan ruangan/lantai prosedural serta karakter 2D *flat cartoon* senada yang mendukung *Y-sorting* (kedalaman visual) dan interaksi klik untuk inspeksi log/artefak.

### Non-Goals (Out of Scope untuk MVP v0.1)
- **NG-01**: Integrasi multi-CLI selain Antigravity (`agy`) seperti Claude Code, Codex, atau Cursor - ditunda ke v0.2 setelah adapter `agy` stabil.
- **NG-02**: Deployment cloud multi-tenant, autentikasi akun publik, atau kolaborasi multiplayer lintas jaringan internet - MVP ketat berjalan di `127.0.0.1` (*local-only*).
- **NG-03**: Drag-and-drop map editor penuh untuk mendesain ulang tata letak furnitur kantor dari nol - MVP menggunakan layout kantor *data-driven* (JSON) yang rapi dengan zona tetap per departemen.
- **NG-04**: Fine-tuning bobot model LLM (LoRA/RLHF) - "training role" di MVP berarti *prompt/skill engineering*, SOP, memory/context file per role, dan *tool policy*.

### Success Metrics & Guardrails

| Metric Type | Metric Name | Baseline | Target | Measurement Source | Evidence Tag |
|---|---|---|---|---|---|
| North Star | Sesi kerja `agy` harian yang dipantau/dijalankan via Virtual Office | `0` (hanya terminal) | `>= 5` sesi/minggu saat dogfood lokal | Log event lokal (`session_observed` / `task_dispatched`) | `[Assumption]` |
| Primary KPI | Time-to-First-Office (waktu setup dari jalankan perintah sampai kantor live) | N/A | `< 60 detik` | Pengujian instalasi lokal (UAT) | `[Estimate]` |
| Primary KPI | Akurasi pemetaan status agent (`PreToolUse`/`PostToolUse` -> animasi) | N/A | `>= 98%` event terklasifikasi benar | Integration test suite (`TC-002`) | `[Estimate]` |
| Guardrail | Event-to-Canvas latency (p95 dari hook/stream ke update UI) | N/A | `< 250ms` | Timestamp delta di telemetry lokal | `[Estimate]` |
| Guardrail | Overhead latensi pada eksekusi `agy` akibat hook | `0ms` | `< 150ms` per hook call (fail-open) | Benchmark hook script (`TC-005`) | `[Estimate]` |
| Guardrail | Stabilitas frame rate Canvas 2D (6–8 karakter + 54 props) | N/A | `>= 50 FPS` (target `60 FPS`) di browser laptop | Chrome DevTools Performance | `[Estimate]` |

## 3. Target Users, Personas & Jobs-to-be-Done (JTBD)

| Persona | Role / Segment | Core Job-to-be-Done (JTBD) | Current Workaround | Evidence Status |
|---|---|---|---|---|
| Primary | Solo Developer / AI Power User (pengguna lokal `agy`) | Saat saya menjalankan beberapa agent AI untuk membangun fitur (PM, FE, BE, QA), saya ingin melihat progres, komunikasi, dan hambatan setiap agent secara visual di satu layar kantor 2D, agar saya bisa langsung tahu status proyek dan memberi arahan tanpa membaca ratusan baris log terminal. | Membuka banyak tab terminal / membaca log mentah `agy` satu per satu | `hypothesis` |
| Secondary | Tech Lead / Kontributor Open-Source | Saat saya ingin membagikan standar kerja tim AI (SOP QA, Frontend, Backend) ke proyek lain, saya ingin mendefinisikan role agent sebagai *skill/config* modular yang bisa dipasang di repo mana saja, agar tim bisa melihat simulasi kerja agent yang seragam. | Menyalin file prompt Markdown manual antar proyek tanpa visualisasi | `hypothesis` |

## 4. User Flows & UX Specifications

### 4.1 Alur Utama Hybrid (Observer + Orchestrator)

```mermaid
flowchart TD
    A["Developer menjalankan Virtual Office Server (localhost)"] --> B["Buka Web Virtual Office 2D di Browser"]
    B --> C{"Sumber Aktivitas Agent?"}
    C -- "Terminal agy (Observer Mode)" --> D["Hooks (.agents/hooks.json) + Transcript Watcher menangkap event"]
    C -- "Web UI (Orchestrator Mode)" --> E["Pilih Role (Owner/PM/FE/BE/QA) & Ketik Tugas"]
    E --> F{"Validasi Input & Status Agent?"}
    F -- "Tidak Valid / Agent Sibuk" --> G["Tampilkan Pesan Inline / Opsi Antre (Queue)"]
    F -- "Valid" --> H["Bridge Server spawn agy -p --output-format stream-json"]
    D --> I["Normalisasi Event ke Office Event Bus"]
    H --> I
    I --> J["Broadcast via WebSocket ke Browser"]
    J --> K["Update Posisi, Animasi Karakter, Speech Bubble & Live Feed"]
    K --> L{"Butuh Approval / Terjadi Error?"}
    L -- "Ya" --> M["Highlight Meja (Badge Kuning/Merah) + Panel Inspektor"]
    L -- "Tidak" --> N["Selesai -> Karakter Kembali Idle / Handoff ke Role Berikutnya"]
```

### 4.2 State Machine Animasi Karakter Agent

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Walking: "Ditugaskan ke meja / ruang meeting"
    Walking --> Thinking: "Tiba di meja / PreInvocation"
    Idle --> Thinking: "PreInvocation di meja sendiri"
    Thinking --> Typing: "PreToolUse (edit_file, write_file, run_command)"
    Thinking --> Reading: "PreToolUse (read_file, search_web)"
    Typing --> Thinking: "PostToolUse sukses"
    Reading --> Thinking: "PostToolUse sukses"
    Thinking --> Talking: "Handoff / invoke_subagent / send_message"
    Talking --> Idle: "Pesan terkirim & menunggu balasan"
    Thinking --> WaitingApproval: "Tool butuh izin user / klarifikasi"
    Typing --> Error: "PostToolUse error / exit code != 0"
    WaitingApproval --> Thinking: "User menyetujui / menjawab"
    Error --> Thinking: "Agent mencoba perbaikan / user retry"
    Thinking --> Done: "Stop (NO_TOOL_CALL & fullyIdle=true)"
    Done --> Idle: "Setelah 5 detik cooldown"
```

### 4.3 Sequence Integrasi Realtime (`agy` -> Bridge -> Canvas)

```mermaid
sequenceDiagram
    participant U as Developer (Browser / Terminal)
    participant W as Web 2D Office (Canvas + Panel)
    participant B as Local Bridge Server (127.0.0.1)
    participant A as Antigravity CLI (agy)

    U->>W: Klik karakter "Backend Engineer" & kirim task
    W->>B: POST /api/v1/tasks {roleId: "backend", prompt: "..."}
    B->>B: Muat Role Skill (.agents/skills/vo-role-backend/SKILL.md)
    B->>A: Spawn agy -p --output-format stream-json (dengan role context)
    B-->>W: WS event: agent.state_changed (state: "thinking")
    A-->>B: Hook PreToolUse / NDJSON stream (tool: edit_file)
    B-->>W: WS event: agent.tool_started (state: "typing", bubble: "Edit api.ts")
    A-->>B: Hook PostToolUse (status: ok)
    B-->>W: WS event: agent.tool_finished (log entry appended)
    A-->>B: Hook Stop (NO_TOOL_CALL)
    B-->>W: WS event: agent.completed (state: "done" -> "idle")
```

### 4.4 Required UI / Interaction States

| Screen / Component | Empty State | Loading State | Error State | Success State |
|---|---|---|---|---|
| **2D Office Canvas** | Menampilkan kantor lengkap dengan 5 karakter duduk `Idle` di meja masing-masing + banner tipis *"Siap menerima tugas atau menunggu sesi `agy`"* | Skeleton progress bar saat memuat 54 props atlas & sprite karakter (tanpa layout shift) | Banner merah *"Koneksi ke Bridge Server terputus"* + tombol **Reconnect** & auto-retry eksponensial | Render `60 FPS` dengan animasi halus, *speech bubble* ringkas di atas kepala agent, dan garis/indikator handoff |
| **Agent Inspector Drawer** (saat karakter diklik) | *"Belum ada aktivitas pada sesi ini. Kirim tugas pertama ke `<Role>`."* | Spinner kecil di daftar log & profil skill | Pesan error terstruktur (kode exit / pesan hook) + tombol **Retry Task** / **Copy Log** | Menampilkan role SOP, status terkini, live stream tool calls, file yang diubah, dan input prompt cepat |
| **Task Dispatch / Handoff Modal** | Form bersih dengan pilihan Role, template tugas singkat, dan input prompt | Tombol submit berubah *"Mengirim ke agy..."* (disabled untuk mencegah double submit) | Validasi inline (prompt kosong / `agy` CLI tidak ditemukan di PATH) tanpa menghapus teks input | Modal tertutup, karakter tujuan menampilkan bubble *"Menerima tugas..."*, task muncul di Live Activity Feed |
| **Role & Skill Manager Panel** | Daftar 5 role bawaan (`Owner`, `PM`, `Frontend`, `Backend`, `QA`) dengan status `Active` | Indikator memuat file `SKILL.md` per role | Peringatan jika file `SKILL.md` role rusak/hilang + opsi *Reset ke Default* | Konfirmasi *"Profil role tersimpan"* dan perubahan SOP langsung berlaku pada tugas berikutnya |

## 5. User Stories & Acceptance Criteria

### US-001: Memantau Aktivitas `agy` Terminal secara Realtime di Kantor 2D (Observer Mode)
Sebagai **Developer**, saya ingin sesi `agy` yang saya jalankan di terminal otomatis muncul sebagai animasi kerja agent di web Virtual Office, sehingga saya bisa memantau langkah agent tanpa membaca log mentah.

- **Acceptance Criteria**:
  - **Given** Local Bridge Server berjalan di `127.0.0.1` dan `.agents/hooks.json` sudah terpasang di workspace,
  - **When** saya menjalankan `agy` di terminal dan agent memanggil `read_file` lalu `edit_file` dan selesai (`Stop`),
  - **Then** dalam `< 250ms` per event, karakter terkait di Canvas berpindah state `Idle -> Thinking -> Reading -> Typing -> Done -> Idle`, menampilkan *speech bubble* ringkas nama tool/file, dan mencatat entri berurutan di Live Activity Feed.
- **Negative Case**:
  - **Given** Local Bridge Server sedang mati saat saya menjalankan `agy` di terminal,
  - **When** hook `PreToolUse` atau `PostToolUse` terpanggil oleh `agy`,
  - **Then** script hook selesai *fail-open* dalam `< 150ms` dengan output JSON valid (`{}` atau `{"decision": "allow"}`) sehingga pekerjaan `agy` di terminal tidak terblokir atau crash.

### US-002: Menugaskan Pekerjaan ke Role Spesifik dari Web UI (Orchestrator Mode)
Sebagai **Developer**, saya ingin mengklik karakter role tertentu (misalnya `Backend Engineer` atau `QA Engineer`) di kantor 2D lalu memberikan instruksi tugas, sehingga `agy` menjalankan tugas tersebut sesuai SOP role tersebut.

- **Acceptance Criteria**:
  - **Given** browser terhubung ke Bridge Server dan `agy` tersedia di `PATH`,
  - **When** saya mengklik karakter `QA Engineer`, mengetik *"Jalankan unit test dan laporkan bug"*, dan menekan **Kirim**,
  - **Then** Bridge Server memuat SOP role QA, menjalankan `agy -p ... --output-format stream-json` dengan konteks role tersebut, memindahkan karakter QA ke state `Thinking`/`Typing`, dan menayangkan hasil ringkasan akhirnya di Inspector Drawer.
- **Negative Case**:
  - **Given** saya mengirim prompt kosong atau `agy` tidak ditemukan di sistem,
  - **When** saya menekan **Kirim**,
  - **Then** sistem menolak dengan kode error jelas (`422` untuk prompt kosong, `503` jika binary `agy` tidak ditemukan), menampilkan pesan perbaikan di UI, dan tidak mengubah state karakter menjadi `Working`.

### US-003: Melatih & Mengustomisasi Jobdesk / Role Agent Berbasis Skill
Sebagai **Developer**, saya ingin melihat, mengedit, dan menambah peran agent (`Owner`, `Project Manager`, `Frontend`, `Backend`, `QA`, atau role baru seperti `DevOps`/`UI Designer`), sehingga setiap agent bekerja sesuai SOP, gaya komunikasi, dan batasan ruang lingkup masing-masing.

- **Acceptance Criteria**:
  - **Given** saya membuka panel **Role & Skill Manager**,
  - **When** saya mengubah SOP/instruksi atau *allowed workspace scope* untuk role `Frontend Engineer` lalu menyimpannya,
  - **Then** file konfigurasi/skill role terkait diperbarui di disk (`.agents/skills/vo-role-frontend/SKILL.md` atau `roles.json`) dan tugas berikutnya yang dikirim ke `Frontend Engineer` otomatis menggunakan instruksi terbaru.
- **Negative Case**:
  - **Given** saya mencoba membuat role baru dengan nama kosong atau ID duplikat (`qa`),
  - **When** saya menekan **Simpan**,
  - **Then** sistem menolak dengan HTTP `409`/`422`, menampilkan pesan validasi inline, dan mempertahankan isian form.

### US-004: Visualisasi Handoff & Kolaborasi Antar-Agent
Sebagai **Developer**, saya ingin melihat visualisasi ketika satu role mendelegasikan atau menyerahkan pekerjaan ke role lain (misalnya `Project Manager` -> `Frontend` & `Backend` -> `QA`), sehingga alur kerja tim AI terasa nyata dan mudah dilacak.

- **Acceptance Criteria**:
  - **Given** agent `Project Manager` memanggil subagent atau memicu handoff terstruktur ke `Frontend` dan `Backend`,
  - **When** event handoff diterima Bridge Server,
  - **Then** karakter `Project Manager` menampilkan animasi `Talking` (atau berjalan sebentar menuju area tim/meja terkait), muncul indikator/garis alur tugas ke meja tujuan, dan kedua karakter tujuan berpindah dari `Idle` ke `Thinking`.
- **Negative Case**:
  - **Given** event subagent tidak menyebutkan role yang dikenal dalam daftar role,
  - **When** Bridge Server menerima event tersebut,
  - **Then** sistem otomatis menempatkannya pada avatar *Dynamic Guest Agent* di area *Meeting/Hot-Desk* tanpa memunculkan error di Canvas.

### US-005: Inspeksi Detail Aktivitas, File yang Diubah, & Intervensi Error
Sebagai **Developer**, saya ingin mengklik karakter yang sedang bekerja atau mengalami error untuk melihat detail tool call, file yang disentuh, serta opsi menghentikan atau mengulang tugas.

- **Acceptance Criteria**:
  - **Given** sebuah agent sedang berjalan atau baru selesai/error,
  - **When** saya mengklik karakter tersebut di Canvas,
  - **Then** Inspector Drawer terbuka menampilkan timeline langkah (`stepIdx`), nama tool, ringkasan argumen aman (tanpa secret), daftar file yang diubah, durasi, serta tombol **Cancel Run** (jika berjalan) atau **Retry** (jika error).
- **Negative Case**:
  - **Given** argumen tool atau log mengandung nilai sensitif (seperti `API_KEY`, `TOKEN`, `SECRET`, isi `.env`),
  - **When** event dikirim ke WebSocket dan ditampilkan di Inspector Drawer,
  - **Then** Bridge Server otomatis menyensor (*redact*) nilai sensitif menjadi `[REDACTED]` sebelum disiarkan ke browser.

## 6. Functional Requirements

| ID | Priority | Linked Story | Requirement Description | Acceptance Verification | Dependencies |
|---|---|---|---|---|---|
| FR-001 | P0 (Must) | US-001 | Sistem harus menyediakan script hook ringan untuk `.agents/hooks.json` (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation`, `Stop`) yang meneruskan event ke Local Bridge Server secara non-blocking (*fail-open* `< 150ms`). | Verified by `TC-001`, `TC-005` | `agy` CLI lokal |
| FR-002 | P0 (Must) | US-001, US-004 | Sistem harus menyediakan **Local Bridge Server** (`127.0.0.1`) yang menerima event hook (HTTP POST), menonton `transcript.jsonl` (opsional/fallback), menormalisasi event ke skema `OfficeEvent`, dan menyiarkannya via WebSocket ke browser. | Verified by `TC-002` | FR-001 |
| FR-003 | P0 (Must) | US-001, US-004 | Sistem harus merender **2D Virtual Office Canvas** menggunakan 54 props dari `assets/ModernOffice2DProps_v1.0` (via atlas JSON atau individual PNG), lantai/dinding prosedural bernuansa selaras, dan *Y-sorting* (depth sorting berdasarkan koordinat Y bottom-center). | Verified by `TC-003` | `ModernOffice2DProps_v1.0` |
| FR-004 | P0 (Must) | US-001, US-004 | Sistem harus menyediakan karakter 2D *flat cartoon* senada untuk 5 peran default (`Owner`, `Project Manager`, `Frontend`, `Backend`, `QA`) + 1 *Guest/Dynamic Agent* dengan minimal 6 state visual (`idle`, `thinking`, `reading`, `typing`, `talking`, `error`/`done`) serta *speech bubble* ringkas. | Verified by `TC-003` | FR-003 |
| FR-005 | P0 (Must) | US-002 | Sistem harus mendukung **Orchestrator Dispatch**: endpoint `POST /api/v1/tasks` yang memuat SOP role terkait dan mengeksekusi `agy -p <prompt> --output-format stream-json` (mendukung `--conversation` untuk kelanjutan sesi role) serta menyiarkan progresnya ke Canvas secara realtime. | Verified by `TC-004` | FR-002, FR-006 |
| FR-006 | P0 (Must) | US-003 | Sistem harus menyimpan definisi peran (*Role Skill Profile*) secara modular di disk (metadata zona meja, warna/avatar, model default, dan file instruksi `SKILL.md` / prompt per role) dengan 5 role bawaan siap pakai. | Verified by `TC-004` | None |
| FR-007 | P0 (Must) | US-005 | Sistem harus menyediakan **Agent Inspector Drawer & Live Activity Feed** di UI web untuk melihat timeline langkah, tool calls, file yang diubah, tombol **Cancel Run** (mengirim `SIGINT`/`SIGTERM` ke child process `agy`), dan **Retry**. | Verified by `TC-004`, `TC-006` | FR-002, FR-005 |
| FR-008 | P0 (Must) | US-005 | Sistem harus melakukan **Secret Redaction** di sisi Bridge Server sebelum menyiarkan log/argumen tool ke WebSocket atau menyimpannya ke riwayat sesi lokal. | Verified by `TC-006` | FR-002 |
| FR-009 | P1 (Should) | US-003 | Sistem sebaiknya menyediakan UI **Role & Skill Editor** di web untuk menambah role baru, mengedit SOP `SKILL.md`, dan memilih meja/zona kantor tanpa mengedit file manual. | Verified by `TC-004` | FR-006 |
| FR-010 | P1 (Should) | US-004 | Sistem sebaiknya mendukung **Multi-Role Workflow Chain** (mis. Owner -> PM -> FE/BE -> QA) dengan visualisasi animasi karakter berjalan ke ruang rapat/meja rekan saat handoff. | Verified by `TC-003`, `TC-004` | FR-004, FR-005 |
| FR-011 | P1 (Should) | US-001 | Sistem sebaiknya menyediakan **Session Replay / Timeline Scrubber** untuk memutar ulang pekerjaan agent dari riwayat `OfficeEvent` yang tersimpan lokal. | Verified by `TC-002` | FR-002 |
| FR-012 | P2 (Could) | US-001 | Sistem dapat menyediakan **Plugin Adapter Interface** agar di versi berikutnya CLI lain (Claude Code, Codex, Gemini CLI) bisa mengirim event ke `OfficeEvent` schema yang sama. | Verified by kontrak adapter | FR-002 |

## 7. Non-Functional Requirements

| ID | Category | Requirement | Target / Threshold | Verification Method |
|---|---|---|---|---|
| NFR-001 | Performance | Latensi propagasi event dari hook/`stream-json` hingga update visual di Canvas 2D | p95 `< 250ms` `[Estimate]` | Benchmark timestamp E2E |
| NFR-002 | Performance | Overhead hook script sinkron terhadap loop eksekusi `agy` | `< 150ms` timeout keras; fail-open jika server mati `[Estimate]` | Automated hook fault test (`TC-005`) |
| NFR-003 | Rendering | Performa rendering 2D Canvas (props + karakter animasi + speech bubbles) | `>= 50 FPS` (target `60 FPS`) pada resolusi `1440x900` `[Estimate]` | Browser performance profiling |
| NFR-004 | Security & Privacy | Bind server ketat pada `127.0.0.1` (bukan `0.0.0.0`), validasi Origin WebSocket, redaksi secret/token/PII di log, dan zero pengiriman data proyek ke server eksternal | Zero paparan ke jaringan LAN/publik; 100% pola secret ter-redact | Security checklist & unit test (`TC-006`) |
| NFR-005 | Reliability & Portability | Instalasi mudah sebagai skill/tool lokal di macOS/Linux tanpa dependensi layanan cloud eksternal; auto-reconnect WebSocket saat server restart | Reconnect `< 3 detik`; nol crash saat malformed NDJSON | Fault-injection integration test |
| NFR-006 | Accessibility | Panel UI (Task Dispatch, Inspector, Activity Feed) dapat dinavigasi keyboard dengan kontras teks terbaca (WCAG 2.1 AA) dan memiliki opsi *Reduced Motion* untuk animasi | WCAG 2.1 AA pada seluruh panel kontrol | Manual keyboard & contrast audit |
| NFR-007 | Token Efficiency | Visualisasi Observer Mode tidak menambah konsumsi token LLM (`0` panggilan LLM ekstra & tanpa menyuntikkan prompt tambahan lewat hook); Orchestrator Mode mendukung routing model/effort hemat per role dan membatasi runaway loop | `0` token overhead pada Observer Mode; SOP `SKILL.md` per role `<= 500 token` `[Estimate]` | Audit payload hook & config role (`TC-001`, `TC-004`) |

## 8. Edge Cases & Error Handling

| ID | Scenario / Failure Mode | Expected System Behavior | User-Facing Feedback | Recovery Path |
|---|---|---|---|---|
| EC-001 | Bridge Server mati saat `agy` berjalan di terminal | Hook script mencapai timeout `<= 150ms`, tidak throw error, dan mengembalikan `{}` / `{"decision":"allow"}` ke stdout | Terminal `agy` berjalan normal tanpa gangguan | Mulai ulang Bridge Server; sesi baru otomatis tersambung |
| EC-002 | Double-click saat kirim task atau mengirim task ke role yang sedang `Working` | Cek idempotency key (`clientRequestId`); jika role sedang sibuk, masukkan ke antrean (*task queue*) atau tolak `409` sesuai mode | Badge *"1 tugas dalam antrean"* atau tombol submit disabled saat mengirim | Otomatis eksekusi antrean setelah task aktif selesai |
| EC-003 | Proses anak `agy -p` hang / melebihi batas waktu atau crash dengan exit code non-zero | Tangkap `stderr`/exit code, ubah state karakter ke `Error`, hentikan proses yatim (*orphan process*) saat server berhenti | Karakter menampilkan ikon `!` merah + pesan error ringkas di Inspector Drawer | User klik **Retry** atau **Cancel** |
| EC-004 | Aktivitas subagent anonim / `conversationId` baru yang tidak cocok dengan 5 role bawaan | Petakan otomatis ke slot *Guest Agent* di area *Meeting Table / Hot-Desk* dengan label nama/ID pendek | Avatar tamu muncul dengan label role/subagent dari payload | Hilang/idle otomatis setelah sesi `Stop` |
| EC-005 | WebSocket browser terputus sementara (mis. laptop sleep atau server restart) | Client melakukan reconnect backoff (`1s, 2s, 4s`), lalu meminta snapshot state terakhir (`GET /api/v1/office/state`) | Status bar kanan atas berubah kuning *"Menyambungkan ulang..."* | Sinkronisasi penuh state kantor otomatis saat tersambung |
| EC-006 | Payload `PreToolUse` mengandung rahasia (`.env`, Bearer token, API key) | Middleware redaksi mengganti nilai rahasia dengan `[REDACTED]` sebelum masuk ke event bus & penyimpanan memori | Inspector menampilkan argumen aman dengan penanda `[REDACTED]` | Tidak perlu aksi user |

## 9. Data & API Contract Outline (Coding-Agent Ready)

Bagian ini mendefinisikan batas kontrak implementasi MVP (detail ERD lengkap & diagram arsitektur sistem akan didalami pada `03-architecture.md` dan `04-data-model.md`).

### Core Entities & Invariants
- **`RoleProfile`**: `{ id, name, title, deskZoneId, seatCoord: {x, y}, avatarStyle, skillPath, defaultModel, status }` - *Invariant*: `id` unik (`lowercase-slug`); setiap role aktif memiliki `seatCoord` valid di peta kantor.
- **`AgentRuntimeState`**: `{ agentId, roleId, conversationId?, state: "idle"|"walking"|"thinking"|"reading"|"typing"|"talking"|"waiting_approval"|"error"|"done", currentTaskId?, currentTool?, speechText?, lastUpdatedAt }` - *Invariant*: satu `agentId` hanya memiliki satu `state` aktif pada satu waktu.
- **`OfficeEvent`**: `{ eventId, timestamp, source: "agy_hook"|"agy_stream"|"orchestrator"|"system", type, agentId, roleId, conversationId?, stepIdx?, payload }` - *Invariant*: *append-only*, payload sudah melalui secret redaction.
- **`TaskRun`**: `{ taskId, clientRequestId, roleId, prompt, status: "queued"|"running"|"completed"|"failed"|"cancelled", pid?, startedAt, finishedAt?, summary?, error? }` - *Invariant*: `clientRequestId` unik untuk mencegah duplikasi dispatch.

### Key Interface / API Contracts

| Operation | Method / Trigger | Input Contract | Output / Side Effects | Error Codes |
|---|---|---|---|---|
| **Ingest Hook Event** | `POST /api/v1/hooks/agy` | Payload JSON standar Antigravity Hook (`hookEventName`, `conversationId`, `toolCall?`, `stepIdx?`, `error?`) | `202 Accepted` + normalisasi ke `OfficeEvent` + broadcast WebSocket | `400`, `413` |
| **Get Office Snapshot** | `GET /api/v1/office/state` | None | `200 OK` `{ officeMap, roles[], agents[], recentEvents[] }` | `500` |
| **Dispatch Role Task** | `POST /api/v1/tasks` | `{ "clientRequestId": "uuid", "roleId": "backend", "prompt": "string", "conversationId?": "string", "model?": "string" }` | `201 Created` `{ taskId, status }` + spawn proses `agy -p --output-format stream-json` | `400`, `409`, `422`, `503` |
| **Cancel Running Task** | `POST /api/v1/tasks/:taskId/cancel` | None | `200 OK` `{ taskId, status: "cancelled" }` + kirim `SIGTERM` ke child process | `404`, `409` |
| **Manage Roles** | `GET/POST/PUT /api/v1/roles` | `{ "id": "qa", "name": "QA Engineer", "skillMarkdown": "..." }` | `200/201` + simpan konfigurasi & file `SKILL.md` role | `400`, `409`, `422` |
| **Realtime Stream** | `WS /ws/office` | Query opsional `?sinceEventId=...` | Stream JSON `{ type: "snapshot" \| "event", data: OfficeEvent }` | `1008` (Origin invalid) |

## 10. Analytics & Telemetry Events (Local-Only)

Semua metrik dicatat lokal (file NDJSON/SQLite lokal) untuk evaluasi performa dan *dogfooding*, tanpa pengiriman ke pihak ketiga.

| Event Name | Trigger | Required Properties | Supports Metric | Owner |
|---|---|---|---|---|
| `office_session_opened` | User membuka Web Virtual Office dan WS tersambung | `timestamp`, `active_roles_count`, `props_loaded_ms` | Time-to-First-Office | Engineering |
| `agy_hook_ingested` | Bridge menerima event dari `.agents/hooks.json` | `hook_event`, `ingest_latency_ms`, `mapped_state`, `role_id` | Latency & Akurasi Mapping | Engineering |
| `task_dispatched` | User mengirim task ke role dari Web UI | `task_id`, `role_id`, `model`, `queue_depth` | North Star (Adopsi Hybrid) | Product / Eng |
| `task_completed` | Eksekusi `agy` selesai atau gagal | `task_id`, `role_id`, `status`, `duration_ms`, `tool_calls_count` | Guardrail error rate | Engineering |
| `hook_fail_open_triggered` | Script hook gagal konek / timeout ke Bridge Server | `hook_event`, `elapsed_ms`, `reason` | Guardrail overhead `agy` | Engineering |

## 11. Rollout, Feature Flags & Test Criteria

### Rollout & Rollback Strategy
- **Feature Flags (Config Lokal)**:
  - `ENABLE_ORCHESTRATOR_DISPATCH` (default `true` pada MVP; dapat di-set `false` untuk mode *Read-Only Observer* murni).
  - `ENABLE_AUTO_HANDOFF` (default `false` di MVP v0.1, diaktifkan di P1 setelah single-role dispatch stabil).
- **Rollout Phases**:
  1. **Phase 0 (Local Dogfood)**: Uji langsung di workspace `VirtualOfficeAI` dengan `agy` lokal menggunakan 5 role bawaan.
  2. **Phase 1 (Repo Skill Installable)**: Kemas sebagai skill/plugin lokal yang bisa dipasang ke proyek lain via 1 perintah setup.
  3. **Phase 2 (Open-Source Preview)**: Rilis repositori publik (hanya kode & aset berlisensi aman; tanpa `prds/` lokal).
- **Rollback Trigger**: Nonaktifkan hook (set `"enabled": false` di `.agents/hooks.json`) jika overhead hook melebihi `150ms` atau mengganggu eksekusi normal `agy`.

### Verification & Test Criteria

| ID | Test Level | Linked Req | Test Scenario | Pass Criterion |
|---|---|---|---|---|
| TC-001 | Unit / Integration | FR-001 | Kirim sampel payload `SessionStart`, `PreToolUse`, `PostToolUse`, `Stop` ke script hook via `stdin` | Script mengembalikan JSON valid ke `stdout` dan Bridge mencatat event dalam `< 150ms` |
| TC-002 | Integration | FR-002, FR-011 | Simulasikan aliran 20 event berurutan dan verifikasi pemetaan state + broadcast WebSocket | `>= 98%` event terpetakan ke state yang tepat; latensi p95 `< 250ms` |
| TC-003 | UI / Visual E2E | FR-003, FR-004 | Muat halaman kantor 2D dengan 54 props + 5 karakter aktif berpindah state & *speech bubble* | Semua aset termuat tanpa broken image, Y-sorting benar, FPS `>= 50` |
| TC-004 | Integration / E2E | FR-005, FR-006, FR-007 | Dispatch tugas dari Web UI ke role `QA` (mock/real `agy -p --output-format stream-json`), uji cancel & input kosong | Valid memicu run & stream ke Inspector; input kosong ditolak `422`; cancel menghentikan child process bersih |
| TC-005 | Fault Injection | NFR-002, EC-001 | Matikan Bridge Server lalu jalankan script hook `PreToolUse` | Hook keluar bersih (`exit 0`, stdout valid) dalam `< 150ms` tanpa memblokir `agy` |
| TC-006 | Security Unit | FR-008, NFR-004, EC-006 | Kirim payload tool call berisi `OPENAI_API_KEY=sk-...` dan header `Authorization: Bearer ...` | Nilai sensitif ter-redact menjadi `[REDACTED]` sebelum mencapai WebSocket client |

## 12. Dependencies, Open Questions & Risks

### Dependencies
- **Antigravity CLI (`agy` v1.5.18+)** terpasang lokal dan dapat diakses dari `PATH` `[Verified]` (accessed 2026-11-28).
- **Lisensi Aset `ModernOffice2DProps_v1.0`**: Verifikasi syarat distribusi ulang di [`assets/ModernOffice2DProps_v1.0/Documentation/LICENSE.txt`](../../assets/ModernOffice2DProps_v1.0/Documentation/LICENSE.txt) sebelum rilis open-source publik.
- **Browser modern** (Chrome/Brave/Safari/Edge) dengan dukungan HTML5 Canvas / WebSocket.

### Open Questions

| ID | Question | Owner | Target Resolution Date | Status |
|---|---|---|---|---|
| OQ-001 | Apakah backend Bridge Server & UI MVP lebih baik memakai **Node.js/TypeScript + React/Vite (Canvas 2D / PixiJS)** atau **Python stdlib/FastAPI + Vanilla Canvas/TS**? | Founder / Tech Lead | 2026-11-28 | Resolved: Dipilih **TypeScript Full-Stack (Node.js v24 + React Vite + Custom Canvas 2D)** (lihat [ADR-001](decisions/ADR-001-tech-stack.md)). |
| OQ-002 | Apakah kita perlu memetakan subagent `agy` berdasarkan prefix nama role/tag di prompt agar Observer Mode otomatis mengenali peran tiap subagent? | Founder / Eng | 2026-11-28 | Resolved: Menggunakan aturan *Dual-Source Role Attribution* 4 tingkat (lihat [03-architecture.md](03-architecture.md)). |
| OQ-003 | Apakah lisensi `ModernOffice2DProps_v1.0` mengizinkan bundling langsung di repo open-source publik? | Founder | 2026-11-28 | Resolved: **Dilarang** redistribusi file mentah di repo publik (`LICENSE.txt` `[Verified]`). Aman untuk pemakaian lokal; untuk rilis open-source publik, folder pack harus di-`.gitignore` dengan loader opsional + fallback aset open-source/SVG. |
| OQ-004 | Mode eksekusi `agy -p` dari Web UI: apakah default menggunakan `--mode accept-edits` atau `--mode plan` agar tetap aman saat dieksekusi dari browser? | Founder | 2026-11-28 | Resolved: Default `--mode plan` untuk `Owner`/`PM` dan `--mode accept-edits` untuk `FE`/`BE`/`QA` (lihat [03-architecture.md](03-architecture.md)). |

### Top Product Risks
- Seluruh asumsi berisiko tinggi dan rencana ujinya dilacak di [Assumption Register](13-assumption-register.md); riwayat perubahan dicatat di [Changelog](CHANGELOG.md). Risiko teknis mendalam akan dirinci di `06-risks-and-mitigation.md` pada tahap berikutnya.
