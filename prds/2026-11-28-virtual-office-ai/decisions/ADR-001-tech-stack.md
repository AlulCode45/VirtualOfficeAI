# ADR-001: Pemilihan Tech Stack MVP (TypeScript Node.js + React Vite + HTML5 Canvas 2D)

- **Date**: 2026-11-28
- **Status**: Accepted

## Context
Virtual Office AI membutuhkan dua kemampuan inti secara bersamaan di mesin lokal developer (`127.0.0.1`):
1. Bridge Server berlatensi rendah untuk menerima HTTP hook sinkron (`<= 120ms`), mengelola proses anak `agy -p --output-format stream-json`, dan menyiarkan event realtime via WebSocket.
2. Antarmuka web 2D interaktif `60 FPS` yang merender 54 props dari `ModernOffice2DProps_v1.0` + karakter animasi + panel UI modern (Inspector Drawer, Task Dispatch, Role Editor).

Environment lokal yang sudah terverifikasi memiliki `Node.js v24.16.0`, `npm 11.13.0`, `Bun 1.3.8`, dan `Python 3.15.2` `[Verified]`.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **Option A: TypeScript Full-Stack (Node.js v24 + Fastify/ws + React Vite + Custom HTML5 Canvas 2D)** | Satu bahasa end-to-end (shared types `OfficeEvent`, `RoleProfile`); streaming child process Node.js matang; kontrol penuh atas atlas PNG, Y-sorting, dan karakter prosedural; zero heavy game-engine overhead | Perlu menulis loop animasi & kamera pan/zoom Canvas 2D sendiri (~300-500 baris) |
| **Option B: Python (FastAPI/stdlib) + React Vite + PixiJS** | Python familier untuk skrip data; PixiJS punya WebGL cepat | Dua bahasa & dua runtime berbeda; duplikasi skema data; PixiJS berlebihan untuk 54 props + 6 karakter |
| **Option C: Phaser 3 / Godot Web Export** | Fitur tilemap & animasi bawaan lengkap | Integrasi panel UI web (Drawer, Form Task, Markdown Skill Editor) kaku; ukuran bundle besar; waktu setup lebih lama |

## Decision
Kita memilih **Option A: TypeScript Full-Stack (Node.js v24 Bridge Server + React/Vite UI + Custom HTML5 Canvas 2D Engine)** dengan penyimpanan lokal berbasis JSON/NDJSON.

## Rationale and evidence
- Sesuai kebutuhan `FR-001` sampai `FR-008` di [PRD.md](../PRD.md) dan arsitektur di [03-architecture.md](../03-architecture.md).
- Meminimalkan friksi pengembangan oleh coding agent karena 1 ekosistem TypeScript + `shared/` types mencegah ketidakcocokan kontrak antara Bridge, WebSocket, dan Canvas UI.
- Node.js v24 sudah terpasang lokal `[Verified]`, sehingga tidak perlu instalasi runtime tambahan.

## Consequences and revisit trigger
- **Consequences**: Proyek disusun dalam struktur monorepo ringan (`packages/shared`, `packages/server`, `packages/web`, `scripts/vo-hook.mjs`).
- **Revisit trigger**: Pertimbangkan migrasi renderer ke **PixiJS / WebGL** jika jumlah entitas aktif melebihi `30 agent` atau FPS turun di bawah `50 FPS`; pertimbangkan migrasi log NDJSON ke **SQLite** jika fitur query analitik/replay lintas banyak sesi membutuhkan indeks relasional.
