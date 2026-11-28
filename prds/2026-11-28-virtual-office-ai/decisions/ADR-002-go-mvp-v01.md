# ADR-002: Go with Conditions untuk Implementasi MVP v0.1 Virtual Office AI

- **Date**: 2026-11-28
- **Status**: Accepted

## Context
Seluruh dokumen perencanaan `tech` PRD (`PRD.md`, `03-architecture.md`, `04-data-model.md`, `05-roadmap-and-tasks.md`, `06-risks-and-mitigation.md`, `13-assumption-register.md`) telah selesai disusun dan dievaluasi lewat scorecard berbobot di [17-scorecard-and-decision.md](../17-scorecard-and-decision.md).

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **Option A: Go with Conditions (Bangun MVP v0.1 Lokal M1-M4)** | Langsung membuktikan `A1` & `A2` di mesin lokal dengan biaya Rp 0; segera menghasilkan tool nyata untuk workflow `agy` | Membutuhkan disiplin scope P0 & guardrail hemat token agar tidak meluas |
| **Option B: Passive Observer Saja (Tanpa Orchestrator)** | Risiko token lebih rendah & lebih cepat selesai (~5-7 hari) | Tidak memenuhi kebutuhan user untuk melatih & menugaskan role (`Owner`, `PM`, `FE`, `BE`, `QA`) langsung dari kantor 2D |
| **Option C: Tunda hingga riset pasar eksternal selesai** | Mengurangi risiko demand publik | Tidak relevan untuk fase pertama yang menargetkan dogfood personal lokal dengan biaya infra Rp 0 |

## Decision
Kita memilih **Option A: Go with Conditions (Skor 3.55 / 5.0)** untuk mulai membangun **MVP v0.1 lokal** secara bertahap dari Milestone 1 hingga Milestone 4.

## Rationale and evidence
- Skor scorecard `3.55 / 5.0` stabil pada uji sensitivitas bobot (+/- 10 pts -> `3.45` sampai `3.65`), tercatat di [17-scorecard-and-decision.md](../17-scorecard-and-decision.md).
- Prinsip **Zero-Token Observer** (`NFR-007`), tiered model/effort routing, dan batas SOP `<= 500 token` memastikan visualisasi tidak membebani kuota token `agy` yang ada.

## Consequences and revisit trigger
- **Consequences**: Implementasi dimulai dari Milestone 1 (`packages/shared`, `packages/server`, `scripts/vo-hook.mjs`) sambil langsung menguji `A1` (latensi hook) dan `A2` (format `agy -p --output-format stream-json`).
- **Revisit trigger**: Evaluasi ulang (pivot ke Passive Observer atau ubah mekanisme integrasi) jika `A1` melanggar batas `150ms`, `A2` tidak mendukung streaming bertahap, atau hasil dogfood 1 minggu (`A3`) menunjukkan adopsi rendah.
