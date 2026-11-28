# Go/No-Go Scorecard - Virtual Office AI

Date: 2026-11-28 | Linked ADR: [ADR-002](decisions/ADR-002-go-mvp-v01.md)

## Scoring Rubric (1 to 5, avoid grade inflation)

| Score | Meaning |
|---|---|
| 1 | No evidence / critical blocker / unit economics negative |
| 2 | Weak signal / major unmitigated risk / thin margin |
| 3 | Mixed evidence / viable only if specific conditions are met |
| 4 | Strong multi-source signal / healthy economics / manageable risk |
| 5 | Verified demand (pre-orders/LOI) / strong moat / clear regulatory path |

## Weighted Evaluation

| Criterion | Weight | Score (1-5) | Weighted | Justification (link) |
|---|---|---|---|---|
| Market demand | 20 | 3 | 0.60 | Target awal adalah tool personal/open-source; kebutuhan developer untuk visibilitas multi-agent masuk akal namun belum divalidasi di luar pengguna pribadi ([PRD.md](PRD.md), [Assumption Register](13-assumption-register.md) `A3`) |
| Evidence quality | 15 | 3 | 0.45 | Kapabilitas lokal (`agy` v1.5.18, `hooks.json`, `Node v24`, 54 props, `LICENSE.txt`) sudah `[Verified]` Grade A, namun format riil `stream-json` (`A2`) dan benchmark latensi hook (`A1`) baru akan dibuktikan di M1 |
| Unit economics | 20 | 4 | 0.80 | Biaya infrastruktur `Rp 0/bulan` (`local-only`) `[Verified]` dan arsitektur **Zero-Token Observer** (`0` LLM call untuk visualisasi + tiered `--model`/`--effort` per role) di [03-architecture.md](03-architecture.md) (`NFR-007`) |
| Feasibility | 15 | 4 | 0.60 | Runtime lengkap sudah terpasang lokal (`Node v24.16.0`, `agy 1.5.18`, 54 props PNG) `[Verified]`; ruang lingkup MVP dikunci pada 8 P0 FRs dengan estimasi 10-16 hari ([05-roadmap-and-tasks.md](05-roadmap-and-tasks.md)) |
| Competitive edge | 10 | 3 | 0.30 | Kombinasi kantor 2D realtime + integrasi native `agy` + modular role `SKILL.md` unik dan berguna, meski dapat ditiru jika sudah dirilis publik |
| Risk and compliance | 10 | 4 | 0.40 | Lisensi aset `ModernOffice2DProps_v1.0` sudah terverifikasi (`LICENSE.txt` Grade A -> wajib `.gitignore` jika open-source), keamanan lokal (`127.0.0.1`, Origin check, secret redaction, token guardrail `TR-09`) termitigasi jelas ([06-risks-and-mitigation.md](06-risks-and-mitigation.md)) |
| Founder fit | 10 | 4 | 0.40 | Dibangun untuk kebutuhan workflow `agy` sehari-hari di mesin lokal sendiri dan aset 2D sudah tersedia ([03-architecture.md](03-architecture.md)) |
| **Total** | 100 | | **3.55/5.0** | **Go with conditions** |

Weighted = weight x score / 100.

## Verdict
**Go with conditions (3.55 / 5.0)** - Lanjut membangun **MVP v0.1 lokal (`M1` sampai `M4`)** dengan syarat ketat pada validasi awal `A1`/`A2`, disiplin hemat token (`NFR-007`), dan perlindungan lisensi aset (`TR-07`).

## Sensitivity Check (Weight Shift +/- 10 pts)
- **Shift A (+10 Market demand -> 30, -10 Unit economics -> 10)**: `0.90 + 0.45 + 0.40 + 0.60 + 0.30 + 0.40 + 0.40 = 3.45 / 5.0` -> Verdict tetap **Go with conditions**.
- **Shift B (+10 Unit economics -> 30, -10 Market demand -> 10)**: `0.30 + 0.45 + 1.20 + 0.60 + 0.30 + 0.40 + 0.40 = 3.65 / 5.0` -> Verdict tetap **Go with conditions**.
- Kesimpulan sensitivitas: Keputusan **stabil** (tidak berubah menjadi No-Go maupun Go tanpa syarat pada pergeseran bobot +/- 10 poin).

## Conditions / What would change this verdict
1. **Syarat M1 (Wajib lulus di 2 hari pertama)**: Uji langsung `scripts/vo-hook.mjs` (`TC-005`: fail-open `< 150ms`) dan inspeksi output aktual `agy -p --output-format stream-json` (`A2`). Jika `stream-json` ternyata tidak inkremental, Bridge wajib mengandalkan `hooks.json` + `transcript.jsonl` sebagai jalur realtime utama.
2. **Syarat Hemat Token (`NFR-007` / `TR-09`)**: Observer Mode wajib `0` panggilan LLM ekstra dan `0` suntikan `systemMessage` via hook; SOP tiap role dibatasi `<= 500 token`; default `PM`/`QA` memakai `--model flash --effort low`.
3. **Syarat Lisensi Open-Source (`TR-07` / `A5`)**: Sebelum publikasi repositori ke publik, `assets/ModernOffice2DProps_v1.0/` wajib berada di `.gitignore` dan fallback SVG prosedural harus berfungsi mandiri.
4. **Trigger Pivot / No-Go**: Jika setelah dogfood 1 minggu (`A3`) pengguna lebih sering mematikan tab Virtual Office karena terasa membebani token/CPU atau tidak membantu membaca status kerja agent, sederhanakan produk menjadi *Passive Observer* ringan tanpa Orchestrator.

## Red-team summary (6-Month Pre-Mortem)
- **Skenario Gagal 1 (Token Shock)**: Pengguna menyalakan multi-agent orchestration lalu lupa mematikan atau memicu handoff berantai, sehingga kuota `agy` habis cepat. *Mitigasi*: Zero-token observer, hard `--print-timeout`, tiered `flash`/`low` effort, dan tanpa auto-chaining di MVP.
- **Skenario Gagal 2 (Observer Rapuh / Terblokir)**: Hook sinkron mengalami timeout atau gagal parse payload `agy` versi baru sehingga menghambat kerja di terminal. *Mitigasi*: Hard timeout `120ms` + *fail-open* mutlak (`TC-005`).
- **Skenario Gagal 3 (Kebocoran Aset Berlisensi)**: File PNG komersial `ModernOffice2DProps_v1.0` tidak sengaja ikut ter-push saat membuka repo ke publik. *Mitigasi*: `.gitignore` sejak commit pertama + loader aset modular dengan fallback SVG.
