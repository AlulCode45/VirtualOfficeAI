<p align="center">
  <img src="assets/virtual-office-logo.svg" alt="Virtual Office AI Logo" width="520" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-10B981.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933.svg?logo=node.js&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6.svg?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite-Local%20Zero--Dep-0F766E.svg" alt="SQLite Local" />
  <img src="https://img.shields.io/badge/Observer-0%20Extra%20Tokens-F59E0B.svg" alt="0 Extra Tokens" />
</p>

# Virtual Office AI

[English](README.md) | **Bahasa Indonesia** | [简体中文](README.zh.md)

**Virtual Office 2D Pixel Art & Multi-Agent Role Orchestrator** berbasis lokal (*local-first*) untuk **Antigravity CLI (`agy`)** — lengkap dengan adapter Multi-CLI untuk **Claude Code**, **Codex**, dan **Gemini CLI**.

Pantau tim AI kamu (**Owner**, **Project Manager**, **Frontend**, **Backend**, **QA**, serta role custom hasil rekrutmen) bekerja, berjalan antar meja, menyerahkan tiket tugas, mengalirkan log eksekusi langsung, dan berbagi konteks antar-chat di dalam kantor pixel interaktif layar penuh — dengan **0 token tambahan** di Observer Mode.

> **Panduan Interaktif di Aplikasi**: Klik **`?`** di pojok kanan atas kantor, atau baca [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

---

## Tangkapan Layar (Screenshots)

<p align="center">
  <img src="assets/screenshots/office-day.png" alt="Virtual Office AI — Kantor Pixel 2D" width="100%" />
</p>

| Work Timeline, Folder Grup PM & Live Logs | Menu Settings (Daftar Model Live & AI Router) |
|---|---|
| <img src="assets/screenshots/work-timeline.png" alt="Work Timeline & Grup PM" width="100%" /> | <img src="assets/screenshots/settings-modal.png" alt="Settings Modal" width="100%" /> |

---

## Fitur Utama (v1.0)

- **Alur Kerja 4 Tahap (`Prompt → AI Assign → Live Logs → Output Terformat`)**:
  - Tekan `⌘K` / `Ctrl+K` dan ketik 1 perintah di Command Bar bawah dengan mode **`🧠 AI Auto-Assign`** (atau klik langsung role tertentu).
  - **AI Router** menganalisis intent & katalog role yang tersedia, membuat **Judul Grup Tugas PM** otomatis, lalu menugaskan role yang tepat (dengan fallback 0-token otomatis).
  - **Folder Grup Tugas PM**: Setiap permintaan dikelompokkan rapi beserta alasan assign, langkah berurutan, live logs (`ROUTE / INFO / TOOL / STDERR / ERROR` + `Copy Log`), dan output Markdown lengkap (tabel, checklist, kode, `Copy` / `Perbesar ↗`).
- **Database SQLite Lokal & Shared Team Context Memory**:
  - Menyimpan seluruh riwayat tugas, log, output, dan `conversationId` ke **`.vo-data/office.db`** per proyek secara lokal (menggunakan `node:sqlite` bawaan Node).
  - **Shared Context Antar-Role**: Perintah baru otomatis membawa ringkasan padat (~300 token) dari hasil kerja tim sebelumnya (mis. hasil audit QA → langsung dipahami Backend/Frontend untuk perbaikan).
- **Human-in-the-Loop (`✋ butuh jawaban` + Lanjutkan `--conversation`)**:
  - Saat agent bertanya atau meminta konfirmasi, pipeline otomatis dijeda, muncul banner kuning + tombol jawaban cepat, lalu sesi `--conversation` dilanjutkan tanpa kehilangan konteks.
  - Dilengkapi tombol **`▶ Lanjutkan`**, **`↻ Ulangi`**, dan **`💬 Lanjutkan Chat`**.
- **Pengaturan Lengkap & Manajemen Role (`⚙ Settings`)**:
  - Mengambil daftar model asli langsung dari `agy models`, pengaturan model global & per-role, toggle AI Router, **Timeout Tugas (`0 = tanpa batas`)**, **Sandbox (`--sandbox`)**, **Auto-Approve (`--dangerously-skip-permissions`)**, dan `--add-dir`.
  - **Hire & Hapus Custom Role**: Rekrut role baru (`+ Hire`) beserta `SKILL.md` dan hapus custom role kapan saja (5 role inti tetap terlindungi).
- **Kantor Pixel Hidup Layar Penuh (`100vw × 100vh`)**:
  - 3 Tema Interior (*Oak*, *Cyber*, *Matcha*) + **Mode Siang/Malam** (lampu meja menyala hangat saat bekerja di malam hari, hujan jendela, animasi titik `...`, emote `✋ JAWAB` berdenyut, anti-overlap speech bubble, A* pathfinding, kucing kantor **Mochi**, serta Lo-Fi Synth + MP3 lokal).
- **Keamanan Lokal**:
  - Bind ketat ke `127.0.0.1`, validasi Origin WebSocket (anti-CSWSH), redaksi secret otomatis (`[REDACTED]`), dan auto-exclude `.vo-data/` di `.git/info/exclude` proyek target.

---

## Prasyarat & Cara Menjalankan

- **Node.js** `v20+` (disarankan `v22.5+` / `v24+` untuk `node:sqlite` bawaan)
- **Antigravity CLI (`agy`)** `v1.5.18+` di `PATH`

```bash
git clone https://github.com/AlulCode45/VirtualOfficeAI.git
cd VirtualOfficeAI
npm install
npm run office
```

| Layanan | URL Lokal |
|---|---|
| **Virtual Office 2D HQ** | `http://127.0.0.1:5173/` |
| **Live Task Monitor Server** | `http://127.0.0.1:4174/` |
| **Bridge & Orchestrator API** | `http://127.0.0.1:4173` |

### Pakai di Proyek Lain (1 Perintah)

```bash
node scripts/start-office.mjs --workspace /path/ke/proyek-kamu
```

Database `.vo-data/office.db`, pengaturan, dan konteks tim otomatis terisolasi per proyek.

---

## Lisensi

Proyek ini dirilis di bawah **[Lisensi MIT](LICENSE)**.

- **Pengecualian aset & data lokal**: File audio lokal (`assets/audio/*.mp3|wav|ogg`), database/log runtime (`.vo-data/`), dan paket aset komersial pihak ketiga (`assets/ModernOffice2DProps_v1.0/`) dikecualikan melalui `.gitignore` dan tidak termasuk dalam lisensi MIT repositori ini.
