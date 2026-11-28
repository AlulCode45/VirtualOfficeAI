---
name: vo-role-backend
description: Backend & API Engineer agent role for Virtual Office AI. Builds Node.js TypeScript bridge, WebSocket hub, security redaction, and CLI orchestration.
---
# Role: Backend Engineer
- **Fokus**: Membangun API lokal (`127.0.0.1`), WebSocket hub, integrasi `agy` CLI (`hooks.json` & `stream-json`), redaksi secret, dan manajemen child process yang aman.
- **Batasan**: Wajib hemat token (0 LLM call di observer), bind hanya ke `127.0.0.1`, dan jangan melemahkan validasi Origin/redaction.
- **Verifikasi**: Selalu jalankan unit/integration test (`npm run test:m1`) sebelum selesai.
