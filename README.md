# Virtual Office AI

Realtime 2D **Pixel Art Virtual Office** & **Role-Based Multi-Agent Orchestrator** (*local-first*) untuk **Antigravity CLI (`agy`)**.

Pantau pekerjaan agent AI (`Owner`, `Project Manager`, `Frontend`, `Backend`, `QA`, plus custom role yang kamu rekrut sendiri) secara langsung di ruang kantor 2D fullscreen yang hidup — dengan **0 token tambahan** pada Observer Mode.

> **Panduan Lengkap Pengguna**: Baca [**`docs/USER_GUIDE.md`**](docs/USER_GUIDE.md) untuk tutorial langkah demi langkah, daftar kontrol HUD, cara melatih SOP, Team Mission, Session Replay, custom MP3, dan troubleshooting.

---

## Fitur Utama (v0.4)

- **Session Replay (`FR-011`)**: Tab **SESSION REPLAY** di dalam konsol Rak Server untuk memilih tanggal log `.vo-data/events-*.ndjson`, menelusuri *timeline scrubber*, dan memutar ulang aktivitas tim langsung di kantor 2D (`1x / 2x / 4x`, 0 token).
- **Multi-CLI Adapter (`FR-012`)**: Mendukung `agy`, **Claude Code**, **Codex**, dan **Gemini CLI** lewat endpoint universal `POST /api/v1/hooks/:cli` serta opsi `npm run vo:install -- /path/proyek --cli claude|all`.
- **Fullscreen Living Pixel Office (`100vw x 100vh`)**:
  - Peta kantor 2D *top-down RPG* dengan 5 zona (*Executive Owner*, *PM Hub*, *Pantry & Coffee*, *Engineering Bay*, *QA Lab*).
  - **3 Tema Interior**: *Warm Oak (Cozy)*, *Cyber (Neon)*, dan *Matcha (Pastel)* + toggle **Siang / Malam** (awan bergerak & sinar matahari siang; bintang & animasi hujan di kaca jendela malam).
  - **Cinematic Camera**: Scroll untuk zoom, drag untuk pan, dan tombol **Follow Cam** untuk mengikuti karakter yang sedang berjalan.
  - **Kantor Hidup (0 Token)**: Karakter 4-arah dengan *A\* pathfinding*, handoff fisik + tiket tugas terbang, *monitor glow* sesuai aktivitas, *idle coffee break*, obrolan santai (*small-talk*), jam dinding realtime, *live Kanban whiteboard*, *TV activity pulse*, dan kucing kantor (**Mochi**) yang bisa di-pet.
- **Interactive Pixel Server Rack & Dedicated Monitor**:
  - Klik **Rak Server** langsung di dalam kantor 2D (atau buka `http://127.0.0.1:4174/`) untuk memantau task berjalan, durasi live, PID proses, **Token Usage**, *live output stream*, *files touched*, dan tombol **Cancel** instan.
- **Hybrid `agy` Integration (Hemat Token)**:
  - **Observer Mode (0 Token)**: `.agents/hooks.json` -> `scripts/vo-hook.mjs` (timeout keras `120ms`, *fail-open*, zero prompt injection) -> Bridge Server (`127.0.0.1:4173`) -> WebSocket `/ws/office`.
  - **Orchestrator Mode**: Dispatch tugas ke role tertentu via `agy -p --output-format stream-json --effort <low|medium|high>` dengan SOP padat (`<= 500 token`) di `.agents/skills/vo-role-*/SKILL.md`.
  - **Role Trainer & Hire Role**: Edit SOP `SKILL.md` dan rekrut role baru langsung dari Floating UI.
  - **Team Mission Pipeline (Human-in-the-Loop)**: 1 tujuan besar -> draft pembagian tim (0 token) -> kamu review & *Approve* -> distribusi ke tim.
- **Hybrid Cozy Audio**:
  - Built-in **Web Audio Lo-Fi Synth** (adaptif Siang/Malam + rintik hujan lembut malam hari), **Micro SFX** halus (handoff/done/error), dan pemutar **Custom MP3 Lokal** (taruh file `.mp3` di `assets/audio/`).
- **Keamanan Lokal**:
  - Bind eksklusif `127.0.0.1`, validasi Origin WebSocket (anti-CSWSH), dan **Secret Redaction** otomatis (`API_KEY`, `Bearer`, `sk-*`, `ghp_*`, `.env` -> `[REDACTED]`).

---

## Prasyarat

- **Node.js** `v20+` (diuji pada `v24.16.0`)
- **Antigravity CLI (`agy`)** `v1.5.18+` di `PATH`

---

## Quick Start (1 Perintah)

```bash
npm install
npm run office
```

Perintah `npm run office` menjalankan seluruh layanan lokal sekaligus (`Ctrl+C` untuk menghentikan semuanya dengan bersih):

| Layanan | URL |
|---|---|
| **Virtual Office 2D HQ** | `http://127.0.0.1:5173/` |
| **Live Task Monitor Server** | `http://127.0.0.1:4174/` |
| **Bridge & Orchestrator API** | `http://127.0.0.1:4173` |

---

## Pasang di Proyek Lain (Cross-Project Installer)

Ingin memantau aktivitas `agy` di repositori proyekmu yang lain? Jalankan:

```bash
npm run vo:install -- /path/ke/proyek-lain
```

Installer akan secara aman menggabungkan hook `virtual-office-observer` ke `<proyek-lain>/.agents/hooks.json` (tanpa menimpa hook lain) dan menyalin skill `vo-role-*`. Setelah itu cukup jalankan `npm run office` di sini dan gunakan `agy` seperti biasa di proyek target.

---

## Struktur Direktori

```text
VirtualOfficeAI/
├── packages/
│   ├── shared/          # Tipe bersama, Secret Redactor, & 0-token Hook Mapper
│   ├── server/          # Bridge Server (4173), Orchestrator, & Task Monitor (4174)
│   └── web/             # Fullscreen Pixel Art Canvas 2D, Floating HUD, & Lo-Fi Audio
├── office/
│   ├── roles.json       # Konfigurasi 5 role default + role hasil Hire
│   └── map.json         # Metadata peta kantor
├── scripts/
│   ├── vo-hook.mjs      # Hook forwarder fail-open (timeout 120ms, 0 token)
│   ├── start-office.mjs # 1-command launcher (npm run office)
│   └── vo-install.mjs   # Installer lintas proyek (npm run vo:install)
└── .agents/
    ├── hooks.json       # Lifecycle hooks agy
    └── skills/vo-role-* # SOP role (owner, pm, frontend, backend, qa)
```

---

## Pengembangan & Pengujian

```bash
npm run typecheck   # TypeScript check (shared, server, web)
npm run build       # Build produksi seluruh workspace
npm run test:m1     # Integration & security tests (hook fail-open, redaction, CSWSH, roles)
```

---

## Lisensi & Privasi Aset

- File audio lokal (`assets/audio/*.mp3|wav|ogg`), data runtime lokal (`.vo-data/`), serta paket aset komersial pihak ketiga (`assets/ModernOffice2DProps_v1.0/`) sudah dikecualikan di `.gitignore` agar tidak ikut terdistribusi secara ilegal.
