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

### Milestone 1: Realtime Bridge, Hook Forwarder & Secret Redactor (Hari 1-3 `[Estimate]`)
- **Goal**: Event dari terminal `agy` mengalir ke Bridge Server dan disiarkan ke WebSocket client dengan overhead hook `< 150ms` (fail-open).
- **Tasks**:
  - [ ] **T-101**: Inisialisasi monorepo TypeScript ringan (`packages/shared`, `packages/server`, `packages/web`) + `package.json` workspaces.
  - [ ] **T-102**: Definisikan shared types (`OfficeEvent`, `RoleProfile`, `AgentRuntimeState`, `TaskRun`) di `packages/shared/src/types.ts`.
  - [ ] **T-103**: Bangun Bridge Server (`127.0.0.1:4173`) dengan endpoint `POST /api/v1/hooks/agy`, `GET /api/v1/office/state`, dan `WS /ws/office` (termasuk Origin guard).
  - [ ] **T-104**: Implementasikan **Secret Redaction Middleware** (`FR-008`) & NDJSON event logger di `.vo-data/`.
  - [ ] **T-105**: Buat script `scripts/vo-hook.mjs` (timeout `120ms`, fail-open) dan contoh konfigurasi `.agents/hooks.json`.
  - [ ] **T-106**: Uji validasi `A1` & `TC-001`, `TC-005`, `TC-006` (benchmark latensi hook + fault injection saat server mati + redaksi secret).

### Milestone 2: 2D Virtual Office Canvas & Character Engine (Hari 4-7 `[Estimate]`)
- **Goal**: Peta kantor 2D hidup di browser pada `60 FPS` menggunakan 54 props `ModernOffice2DProps_v1.0` + karakter 5 role dengan Y-sorting.
- **Tasks**:
  - [ ] **T-201**: Buat `office/map.json` yang memetakan 5 zona kantor (*Executive Owner*, *PM Hub*, *Engineering Bay FE/BE*, *QA Lab*, *Meeting/Guest Lounge*) dan koordinat props dari `ModernOffice2DProps_v1.0`.
  - [ ] **T-202**: Implementasikan **Modular Asset Loader** (memuat atlas `modern_office_props_tilesheet_packed.json` / individual PNG dari `/assets/office-props/*` + fallback SVG/Canvas prosedural jika pack tidak ada).
  - [ ] **T-203**: Bangun **HTML5 Canvas 2D Engine** (lantai & dinding 2.5D prosedural, *Y-sorting* bottom-center, kamera pan/zoom halus, hit-testing klik karakter).
  - [ ] **T-204**: Bangun **2D Flat Cartoon Character Renderer** untuk 5 role bawaan + *Guest Agent* dengan 7 animasi state (`idle`, `walking`, `thinking`, `reading`, `typing`, `talking`, `error`/`done`) dan *speech bubble* ringkas.
  - [ ] **T-205**: Hubungkan Canvas Engine ke WebSocket client dengan auto-reconnect backoff & state snapshot sync (`EC-005`).
  - [ ] **T-206**: Uji `TC-002` & `TC-003` (simulasi 20 event berurutan + verifikasi `>= 50 FPS` & Y-sorting).

### Milestone 3: Hybrid Orchestrator, Role Skills & Control UI (Hari 8-11 `[Estimate]`)
- **Goal**: Pengguna dapat mengklik karakter role di kantor, menugaskan pekerjaan ke `agy -p --output-format stream-json`, melihat progres di Inspector Drawer, dan membatalkan/mengulang tugas.
- **Tasks**:
  - [ ] **T-301**: Buat `office/roles.json` dan 5 file **Role Skill** bawaan:
    - `.agents/skills/vo-role-owner/SKILL.md`
    - `.agents/skills/vo-role-pm/SKILL.md`
    - `.agents/skills/vo-role-frontend/SKILL.md`
    - `.agents/skills/vo-role-backend/SKILL.md`
    - `.agents/skills/vo-role-qa/SKILL.md`
  - [ ] **T-302**: Bangun **Orchestrator Process Manager** (`POST /api/v1/tasks`, `POST /api/v1/tasks/:id/cancel`, idempotency `clientRequestId`, antrean per role, streaming parser NDJSON `agy -p`, dan cleanup child process saat exit).
  - [ ] **T-303**: Bangun **Agent Inspector Drawer** & **Live Activity Feed** di React (timeline langkah, daftar file diubah, log aman ter-redact, tombol Cancel & Retry).
  - [ ] **T-304**: Bangun **Task Dispatch Modal** (pilih role, prompt, opsional lanjutkan `conversationId`, validasi inline).
  - [ ] **T-305**: Implementasikan **Subagent / Handoff Visual Indicator** (garis/pulsa alur kerja antar-meja ketika role mendelegasikan tugas).

### Milestone 4: QA Verification, Polish & Local Dogfooding (Hari 12-14 `[Estimate]`)
- **Goal**: Seluruh kriteria uji `TC-001` sampai `TC-006` lulus, 1 perintah startup (`npm run dev` / `vo start`), siap dipakai harian di lokal.
- **Tasks**:
  - [ ] **T-401**: Jalankan pengujian end-to-end otomatis (`TC-001`–`TC-006`) + verifikasi keamanan lokal (`127.0.0.1`, Origin check, secret redaction).
  - [ ] **T-402**: Tambahkan opsi *Reduced Motion* & navigasi keyboard WCAG 2.1 AA pada seluruh panel UI (`NFR-006`).
  - [ ] **T-403**: Sediakan perintah 1-klik setup hook & startup (`npm run vo:setup` & `npm run vo:start`) untuk target *Time-to-First-Office* `< 60 detik`.
  - [ ] **T-404**: Dogfooding nyata di workspace lokal pada 5 tugas lintas role (`Owner -> PM -> FE/BE -> QA`) dan catat hasil evaluasi asumsi `A1`–`A4`.

## 3. Definition of Done (MVP v0.1)
1. Kedua mode (**Observer** dari terminal `agy` + **Orchestrator** dari Web UI) bekerja bersamaan tanpa konflik.
2. Semua 5 role bawaan memiliki `SKILL.md` aktif dan tampil dengan animasi state yang akurat di kantor 2D (`>= 50 FPS`).
3. Seluruh test `TC-001`–`TC-006` lulus, hook *fail-open* terverifikasi `< 150ms`, dan tidak ada kebocoran secret ke browser.
4. `assets/ModernOffice2DProps_v1.0/` terlindungi di `.gitignore` sebelum repositori dipublikasikan.
