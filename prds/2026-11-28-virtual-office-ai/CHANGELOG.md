# Changelog - Virtual Office AI

## 2026-11-28
- Initialized `tech` PRD workspace via `scripts/init_project.py`.
- Completed Stage 2 Core PRD (`PRD.md` v0.2) covering Hybrid `agy` Observer + Orchestrator scope, 5 default agent roles, Mermaid flows (`flowchart`, `stateDiagram-v2`, `sequenceDiagram`), 5 User Stories with Given/When/Then AC, 12 FRs, 6 NFRs, 6 Edge Cases, API/Event contracts, and 6 Test Criteria.
- Populated `13-assumption-register.md` with 5 tracked technical & product assumptions (verified `ModernOffice2DProps_v1.0` commercial license constraint `A5`).
- Completed Stage 3 Technical Architecture & Planning: authored `03-architecture.md`, `04-data-model.md`, `05-roadmap-and-tasks.md`, `06-risks-and-mitigation.md`, and `decisions/ADR-001-tech-stack.md` (resolved `OQ-001`, `OQ-002`, `OQ-004`).
- Added **Token-Efficiency & Zero-Overhead Architecture** (`NFR-007` in `PRD.md`, Section 3.4 in `03-architecture.md`, `defaultEffort` & `maxTimeoutSec` in `04-data-model.md`, `TR-09` in `06-risks-and-mitigation.md`).
- Completed Stage 4 Go/No-Go Scorecard (`17-scorecard-and-decision.md`: `3.55/5.0` Go with conditions) and logged `decisions/ADR-002-go-mvp-v01.md`.
