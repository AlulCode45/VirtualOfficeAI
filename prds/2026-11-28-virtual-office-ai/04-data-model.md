# 04 - Data Model & Event Schema - Virtual Office AI

Date: 2026-11-28 | Version: v0.1 | Status: Review | Linked Architecture: [03-architecture.md](03-architecture.md)

## 1. Entity-Relationship Diagram (Logical Model)

Meskipun MVP menggunakan penyimpanan ringan berbasis file JSON (konfigurasi statis) + NDJSON *append-only* (event log) + state in-memory, relasi entitas dirancang rapi agar mudah di-upgrade ke SQLite di fase berikutnya.

```mermaid
erDiagram
    OFFICE_MAP ||--o{ OFFICE_ZONE : "contains"
    OFFICE_ZONE ||--o{ ROLE_PROFILE : "assigns_desk"
    ROLE_PROFILE ||--o{ AGENT_RUNTIME_STATE : "instantiates"
    ROLE_PROFILE ||--o{ TASK_RUN : "executes"
    TASK_RUN ||--o{ OFFICE_EVENT : "emits"
    AGENT_RUNTIME_STATE ||--o{ OFFICE_EVENT : "updates_from"

    OFFICE_MAP {
        string mapId PK
        string name
        int widthPx
        int heightPx
        int tileSize
        json propsPlacement
    }

    OFFICE_ZONE {
        string zoneId PK
        string mapId FK
        string label
        string department
        json boundsRect
    }

    ROLE_PROFILE {
        string roleId PK
        string name
        string title
        string deskZoneId FK
        int seatX
        int seatY
        string avatarTheme
        string skillPath
        string defaultModel
        string executionMode
        boolean isDefault
    }

    AGENT_RUNTIME_STATE {
        string agentId PK
        string roleId FK
        string conversationId
        string state
        string currentTaskId FK
        string currentTool
        string speechText
        int posX
        int posY
        string updatedAt
    }

    TASK_RUN {
        string taskId PK
        string clientRequestId UK
        string roleId FK
        string conversationId
        string prompt
        string status
        int pid
        string startedAt
        string finishedAt
        string summary
        string errorMessage
    }

    OFFICE_EVENT {
        string eventId PK
        string timestamp
        string source
        string eventType
        string agentId FK
        string roleId FK
        string taskId FK
        string conversationId
        int stepIdx
        json payloadRedacted
    }
```

## 2. File & Directory Storage Layout (Local-First)

```text
VirtualOfficeAI/
├── .agents/
│   ├── hooks.json                         # Hook konfigurasi agy -> vo-hook.mjs
│   └── skills/
│       ├── vo-role-owner/SKILL.md         # SOP & persona Owner
│       ├── vo-role-pm/SKILL.md            # SOP & persona Project Manager
│       ├── vo-role-frontend/SKILL.md      # SOP & persona Frontend Engineer
│       ├── vo-role-backend/SKILL.md       # SOP & persona Backend Engineer
│       └── vo-role-qa/SKILL.md            # SOP & persona QA Engineer
├── office/
│   ├── map.json                           # Layout ruangan, zona, & koordinat 54 props
│   └── roles.json                         # Metadata role, posisi kursi, warna avatar, default model
└── .vo-data/                              # Di-.gitignore (runtime lokal)
    ├── events-YYYY-MM-DD.ndjson           # Append-only OfficeEvent log (sudah ter-redact)
    └── tasks.json                         # Riwayat TaskRun lokal
```

## 3. Canonical JSON Schemas

### 3.1 `office/roles.json` (RoleProfile)
```json
{
  "roles": [
    {
      "roleId": "owner",
      "name": "Owner",
      "title": "Product Owner / Founder",
      "deskZoneId": "zone-exec",
      "seat": { "x": 180, "y": 170, "facing": "down" },
      "avatarTheme": { "shirt": "#1E3A5F", "accent": "#EAB308", "accessory": "glasses" },
      "skillPath": ".agents/skills/vo-role-owner/SKILL.md",
      "defaultModel": "auto",
      "defaultEffort": "medium",
      "maxTimeoutSec": 180,
      "executionMode": "plan",
      "isDefault": true
    },
    {
      "roleId": "pm",
      "name": "Project Manager",
      "title": "Delivery & Coordination",
      "deskZoneId": "zone-pm",
      "seat": { "x": 420, "y": 170, "facing": "down" },
      "avatarTheme": { "shirt": "#0F766E", "accent": "#F59E0B", "accessory": "clipboard" },
      "skillPath": ".agents/skills/vo-role-pm/SKILL.md",
      "defaultModel": "flash",
      "defaultEffort": "low",
      "maxTimeoutSec": 180,
      "executionMode": "plan",
      "isDefault": true
    },
    {
      "roleId": "frontend",
      "name": "Frontend",
      "title": "Frontend & UI Engineer",
      "deskZoneId": "zone-eng",
      "seat": { "x": 220, "y": 390, "facing": "up" },
      "avatarTheme": { "shirt": "#2563EB", "accent": "#38BDF8", "accessory": "headphones" },
      "skillPath": ".agents/skills/vo-role-frontend/SKILL.md",
      "defaultModel": "auto",
      "defaultEffort": "medium",
      "maxTimeoutSec": 300,
      "executionMode": "accept-edits",
      "isDefault": true
    },
    {
      "roleId": "backend",
      "name": "Backend",
      "title": "Backend & API Engineer",
      "deskZoneId": "zone-eng",
      "seat": { "x": 480, "y": 390, "facing": "up" },
      "avatarTheme": { "shirt": "#334155", "accent": "#10B981", "accessory": "mug" },
      "skillPath": ".agents/skills/vo-role-backend/SKILL.md",
      "defaultModel": "auto",
      "defaultEffort": "medium",
      "maxTimeoutSec": 300,
      "executionMode": "accept-edits",
      "isDefault": true
    },
    {
      "roleId": "qa",
      "name": "QA Engineer",
      "title": "Quality Assurance & Testing",
      "deskZoneId": "zone-qa",
      "seat": { "x": 760, "y": 390, "facing": "left" },
      "avatarTheme": { "shirt": "#7C3AED", "accent": "#F43F5E", "accessory": "badge" },
      "skillPath": ".agents/skills/vo-role-qa/SKILL.md",
      "defaultModel": "flash",
      "defaultEffort": "low",
      "maxTimeoutSec": 240,
      "executionMode": "accept-edits",
      "isDefault": true
    }
  ]
}
```

### 3.2 `OfficeEvent` (WebSocket & NDJSON Log Format)
```json
{
  "eventId": "evt_01JXYZ9A2B3C",
  "timestamp": "2026-11-28T10:50:12.340Z",
  "source": "agy_hook",
  "eventType": "agent.tool_started",
  "agentId": "agent-backend",
  "roleId": "backend",
  "taskId": "task_01JXYZ8001",
  "conversationId": "ec33ebf9-0cba-4100-8142-c61503f6c587",
  "stepIdx": 7,
  "payload": {
    "toolName": "edit_file",
    "summary": "Mengedit server/src/bridge.ts",
    "mappedState": "typing",
    "targetRoleId": null,
    "error": null
  }
}
```

## 4. Hook-to-State Mapping Rules (Deterministic)

| Antigravity Hook / Event | Kondisi `toolCall.name` | Target `AgentRuntimeState.state` | Contoh `speechText` |
|---|---|---|---|
| `SessionStart` | N/A | `idle` -> `thinking` | `"Memulai sesi baru..."` |
| `PreInvocation` | N/A | `thinking` | `"Menganalisis tugas..."` |
| `PreToolUse` | `read_file`, `search_web`, `list_resources` | `reading` | `"Membaca <basename>"` |
| `PreToolUse` | `edit_file`, `write_file`, `run_command` | `typing` | `"Menulis <basename>"` / `"Menjalankan perintah"` |
| `PreToolUse` | `invoke_subagent`, `send_message`, `ask_question` | `talking` (atau `waiting_approval` untuk `ask_question`) | `"Berkoordinasi dengan <role>"` |
| `PostToolUse` | `error` terisi / non-empty | `error` | `"Error pada <toolName>"` |
| `PostToolUse` | Sukses (`error` kosong) | `thinking` | `"Langkah selesai"` |
| `Stop` | `terminationReason == "ERROR"` | `error` | `"Sesi berhenti karena error"` |
| `Stop` | `fullyIdle == true` | `done` (5 detik lalu `idle`) | `"Tugas selesai!"` |

## 5. Retention & Privacy Rules
- Log `.vo-data/events-*.ndjson` disimpan lokal maksimal `14 hari` (rotasi harian otomatis) `[Estimate]`.
- Tidak ada penyimpanan kredensial, token auth, atau variabel `.env` pada `payloadRedacted`; nilai yang cocok dengan pola secret langsung diganti `[REDACTED]` sebelum ditulis ke disk atau dikirim ke WebSocket.
