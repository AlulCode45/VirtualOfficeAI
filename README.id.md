<p align="center">
  <img src="assets/virtual-office-logo.svg" alt="Virtual Office AI Logo" width="520" />
</p>

# Virtual Office AI

[English](README.md) | **Bahasa Indonesia** | [简体中文](README.zh.md)

**Kantor Virtual 2D Pixel Art Realtime & Multi-Agent Role Orchestrator** (*local-first*) untuk **Antigravity CLI (`agy`)** — dilengkapi adapter Multi-CLI bawaan untuk **Claude Code**, **Codex**, dan **Gemini CLI**.

Pantau tim AI-mu (**Owner**, **Project Manager**, **Frontend**, **Backend**, **QA**, plus role baru yang kamu rekrut sendiri) bekerja, berjalan antar-meja, menyerahkan tiket tugas, dan menampilkan output terformat rapi di ruang kantor pixel fullscreen — dengan **0 token LLM tambahan** pada Observer Mode.

> **Panduan Interaktif**: Klik tombol **`? Guide`** di pojok kanan atas layar kantor, atau baca panduan lengkapnya di [**`docs/USER_GUIDE.md`**](docs/USER_GUIDE.md).

---

## Fitur Utama (v0.5)

- **Spotlight Command Bar Semudah CLI + Work Timeline Urut**:
  - Cukup ketik 1 perintah di kotak bawah lalu tekan **`Enter`** — semudah `agy` CLI.
  - Pilih **`★ Tim Urut (PM → BE → FE → QA)`** untuk menjalankan tim secara berurutan otomatis (setiap role menerima ringkasan langkah sebelumnya tanpa *race condition*) atau pilih 1 role spesifik.
  - Panel terpadu **Work Timeline** di sisi kanan menampilkan stepper progres (`PM → BACKEND → FRONTEND → QA`), kartu langkah urut (`#1 -> #2 -> #3 -> #4`), output Markdown rapi (`Copy` / `Perbesar ↗`), file yang diubah, dan total token.
- **Fullscreen Living Pixel Office (`100vw x 100vh`)**:
  - Peta kantor 2D *top-down RPG* penuh layar dengan 5 zona (*Executive Owner*, *PM Hub*, *Pantry & Coffee*, *Engineering Bay*, *QA Lab*).
  - **3 Tema Interior**: *Warm Oak (Cozy)*, *Cyber (Neon)*, dan *Matcha (Pastel)* + toggle **Siang / Malam** (awan bergerak & sinar matahari siang; bintang, rintik hujan di jendela, & *monitor glow* malam hari).
  - **Cinematic Camera**: Scroll untuk zoom, drag untuk pan, dan **`FOLLOW CAM`** untuk mengikuti karakter yang berjalan.
  - **Kantor Hidup (0 Token)**: Karakter 4-arah dengan *A\* pathfinding*, handoff fisik + tiket tugas terbang, *idle coffee break*, obrolan santai antar-role, jam dinding realtime, *live Kanban whiteboard*, *TV activity pulse*, dan kucing kantor (**Mochi**) yang bisa di-pet.
- **Interactive Pixel Server Rack & Dedicated Monitor**:
  - Klik **Rak Server** langsung di dalam kantor 2D (atau buka `http://127.0.0.1:4174/`) untuk memantau task berjalan, durasi live, PID, **Token Usage**, *files touched*, output Markdown rapi (`Copy` / `Perbesar ↗`), dan tombol **Cancel** instan.
- **Session Replay (`FR-011`, 0 Token)**:
  - Buka tab **`SESSION REPLAY`** di konsol Rak Server untuk menelusuri log `.vo-data/events-*.ndjson` atau memutar ulang aktivitas tim langsung di kantor 2D (`1x / 2x / 4x`).
- **Orkestrasi Hybrid Hemat Token**:
  - **Observer Mode (0 Token)**: `.agents/hooks.json` -> `scripts/vo-hook.mjs` (timeout keras `120ms`, *fail-open*, zero prompt injection) -> Bridge Server (`127.0.0.1:4173`) -> WebSocket `/ws/office`.
  - **Orchestrator Mode**: Kirim tugas per peran lewat `agy -p --output-format stream-json --effort <low|medium|high>` dengan SOP padat di `.agents/skills/vo-role-*/SKILL.md`.
  - **Role Trainer & Hire UI**: Edit SOP `SKILL.md` dan rekrut role baru (`DevOps`, `Designer`, `Security`, dll.) langsung dari Floating HUD.
  - **Team Mission Pipeline (Human-in-the-Loop)**: 1 tujuan besar -> draft pembagian tim (0 token) -> kamu review & **Approve & Dispatch**.
- **Hybrid Cozy Audio**:
  - Built-in **Web Audio Lo-Fi Synth** (adaptif Siang/Malam + rintik hujan malam), **Micro SFX** halus, dan pemutar **Custom MP3 Lokal** (`assets/audio/`).
- **Keamanan Lokal**:
  - Bind eksklusif `127.0.0.1`, validasi Origin WebSocket (anti-CSWSH), proteksi *path traversal*, dan **Secret Redaction** otomatis (`API_KEY`, `Bearer`, `sk-*`, `ghp_*`, `.env` -> `[REDACTED]`).

---

## Prasyarat

- **Node.js** `v20+` (diuji pada `v24.16.0`)
- **Antigravity CLI (`agy`)** `v1.5.18+` di `PATH`

---

## Setup & Mulai Cepat

### 1. Clone & Cek Prasyarat
```bash
git clone https://github.com/AlulCode45/VirtualOfficeAI.git
cd VirtualOfficeAI

node -v          # Wajib Node.js v20+
agy --version    # Wajib Antigravity CLI (agy) tersedia di PATH
```

### 2. Install & Jalankan (1 Perintah)
```bash
npm install
npm run office
```

Menjalankan seluruh layanan lokal sekaligus (tekan `Ctrl+C` sekali untuk menghentikan semuanya dengan bersih):

| Layanan | URL Lokal |
|---|---|
| **Virtual Office 2D HQ** | `http://127.0.0.1:5173/` |
| **Live Task Monitor Server** | `http://127.0.0.1:4174/` |
| **Bridge & Orchestrator API** | `http://127.0.0.1:4173` |

### 3. Konfigurasi Opsional (Environment Variables & Audio Lokal)

| Variabel | Default | Keterangan |
|---|---|---|
| `VO_PORT` | `4173` | Port Bridge Server & WebSocket lokal |
| `VO_MONITOR_PORT` | `4174` | Port Live Task Monitor Server |
| `VO_WORKSPACE_ROOT` | Repo saat ini | Folder proyek target untuk eksekusi agent |
| `VO_HOOK_TIMEOUT_MS` | `120` | Batas timeout *fail-open* pada `scripts/vo-hook.mjs` |

- **Jalankan langsung untuk workspace proyek lain**:
  ```bash
  node scripts/start-office.mjs --workspace /path/ke/proyek-lain
  ```
- **Playlist MP3 lokal (opsional)**:
  ```bash
  mkdir -p assets/audio
  # Taruh file .mp3 / .ogg / .wav di assets/audio/ (otomatis di-.gitignore)
  ```

---

## Tutorial: Cara Pakai di Proyek Baru Lain (Cukup 1 Perintah)

Kamu **tidak perlu** meng-clone `VirtualOfficeAI` ke setiap proyek baru. Simpan `VirtualOfficeAI` di 1 folder saja, lalu arahkan langsung ke folder proyek barumu:

```bash
cd VirtualOfficeAI
node scripts/start-office.mjs --workspace /path/ke/proyek-barumu
```

Yang terjadi otomatis:
1. Jika folder `/path/ke/proyek-barumu` belum ada, folder dibuatkan otomatis.
2. `.agents/hooks.json` dan 5 skill `vo-role-*` otomatis dipasang ke proyek tersebut (tanpa menimpa hook lain).
3. Seluruh layanan lokal menyala bersamaan — buka **`http://127.0.0.1:5173/`**.
4. Di **Spotlight Command Bar** bawah, pilih **`★ Tim Urut (PM → BE → FE → QA)`** (atau 1 role saja), ketik perintahmu (mis. *"Buat API & UI kasir simple POS"*), lalu tekan **`Enter`**.
5. Pantau pengerjaan urut (`#1 PM → #2 Backend → #3 Frontend → #4 QA`) dan baca output lengkapnya di panel **Work Timeline** sebelah kanan.

*(Untuk memasang hook Claude Code / Multi-CLI di proyek lain, jalankan `npm run vo:install -- /path/ke/proyek-lain --cli all`.)*

Endpoint hook universal untuk CLI lain (`agy`, `claude`, `codex`, `gemini`, `generic`):
```text
POST http://127.0.0.1:4173/api/v1/hooks/:cli
```

---

## Pengembangan & Pengujian

```bash
npm run typecheck   # TypeScript check (shared, server, web)
npm run build       # Build produksi seluruh workspace
npm run test:m1     # Uji integrasi & keamanan (hooks, redaction, CSWSH, roles, replay, multi-CLI)
```

---

## Privasi & Lisensi Aset

- File audio lokal (`assets/audio/*.mp3|wav|ogg`), log runtime lokal (`.vo-data/`), dan paket aset komersial pihak ketiga (`assets/ModernOffice2DProps_v1.0/`) sudah dikecualikan di `.gitignore`.
