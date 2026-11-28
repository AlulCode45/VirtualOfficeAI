import type { AgentState, AgyHookPayload } from "./types.js";
import { redactString } from "./redactor.js";

export interface MappedHookResult {
  eventType: string;
  mappedState: AgentState;
  summary: string;
  targetRoleId: string | null;
  toolName: string | null;
  error: string | null;
}

const READ_TOOLS = new Set([
  "read_file",
  "view_file",
  "search_web",
  "list_resources",
  "read_resource",
  "grep_search",
  "find_by_name",
  "list_dir"
]);

const WRITE_TOOLS = new Set([
  "edit_file",
  "write_file",
  "replace_file_content",
  "multi_replace_file_content",
  "run_command",
  "write_to_file"
]);

const TALK_TOOLS = new Set(["invoke_subagent", "send_message", "swarm"]);
const APPROVAL_TOOLS = new Set(["ask_question"]);

function shortBasename(rawPath: unknown): string | null {
  if (typeof rawPath !== "string" || !rawPath.trim()) return null;
  const parts = rawPath.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : null;
}

export function inferRoleIdFromText(text: string | undefined, knownRoleIds: string[]): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();

  // Explicit tag: [role:backend] or vo-role-backend
  const explicitMatch = lower.match(/(?:\[role:|vo-role-)([a-z0-9_-]+)/);
  if (explicitMatch && knownRoleIds.includes(explicitMatch[1])) {
    return explicitMatch[1];
  }

  const keywordMap: Array<[string, RegExp]> = [
    ["qa", /\b(qa|quality assurance|tester|testing|unit test|e2e)\b/],
    ["frontend", /\b(frontend|front-end|ui engineer|react|canvas|css)\b/],
    ["backend", /\b(backend|back-end|api engineer|server|database|websocket)\b/],
    ["pm", /\b(project manager|product manager|\bpm\b|roadmap|sprint)\b/],
    ["owner", /\b(owner|founder|ceo|executive)\b/]
  ];

  for (const [roleId, re] of keywordMap) {
    if (knownRoleIds.includes(roleId) && re.test(lower)) {
      return roleId;
    }
  }
  return null;
}

/**
 * Zero-token deterministic mapper from Antigravity hook payloads to 2D office states.
 */
export function mapAgyHookToOffice(
  payload: AgyHookPayload,
  knownRoleIds: string[]
): MappedHookResult {
  const hook = payload.hookEventName ?? "Unknown";
  const toolName = payload.toolCall?.name?.toLowerCase() ?? null;
  const args = payload.toolCall?.args ?? {};
  const err = payload.error ? redactString(payload.error) : null;

  if (hook === "SessionStart") {
    return {
      eventType: "agent.session_started",
      mappedState: "thinking",
      summary: "Memulai sesi baru...",
      targetRoleId: null,
      toolName: null,
      error: null
    };
  }

  if (hook === "PreInvocation") {
    return {
      eventType: "agent.thinking",
      mappedState: "thinking",
      summary: "Menganalisis tugas...",
      targetRoleId: null,
      toolName: null,
      error: null
    };
  }

  if (hook === "PreToolUse" && toolName) {
    if (APPROVAL_TOOLS.has(toolName)) {
      return {
        eventType: "agent.waiting_approval",
        mappedState: "waiting_approval",
        summary: "Menunggu konfirmasi user",
        targetRoleId: null,
        toolName,
        error: null
      };
    }

    if (TALK_TOOLS.has(toolName)) {
      const roleHint =
        (typeof args.Role === "string" ? args.Role : "") ||
        (typeof args.TypeName === "string" ? args.TypeName : "") ||
        (typeof args.Message === "string" ? args.Message : "");
      const targetRoleId = inferRoleIdFromText(roleHint, knownRoleIds);
      return {
        eventType: "agent.handoff",
        mappedState: "talking",
        summary: targetRoleId ? `Berkoordinasi dengan ${targetRoleId}` : "Berkoordinasi dengan subagent",
        targetRoleId,
        toolName,
        error: null
      };
    }

    if (READ_TOOLS.has(toolName)) {
      const file = shortBasename(args.Path ?? args.AbsolutePath);
      return {
        eventType: "agent.tool_started",
        mappedState: "reading",
        summary: file ? `Membaca ${file}` : `Menjalankan ${toolName}`,
        targetRoleId: null,
        toolName,
        error: null
      };
    }

    if (WRITE_TOOLS.has(toolName)) {
      const file = shortBasename(args.Path ?? args.TargetFile);
      const summary =
        toolName === "run_command"
          ? "Menjalankan perintah terminal"
          : file
            ? `Mengedit ${file}`
            : `Menjalankan ${toolName}`;
      return {
        eventType: "agent.tool_started",
        mappedState: "typing",
        summary,
        targetRoleId: null,
        toolName,
        error: null
      };
    }

    return {
      eventType: "agent.tool_started",
      mappedState: "typing",
      summary: `Memakai tool ${toolName}`,
      targetRoleId: null,
      toolName,
      error: null
    };
  }

  if (hook === "PostToolUse") {
    const file = shortBasename(args.Path ?? args.AbsolutePath ?? args.TargetFile);
    const cmd = typeof args.CommandLine === "string" ? args.CommandLine.slice(0, 60) : null;
    const detail = file ? ` (${file})` : cmd ? `: ${cmd}` : "";
    if (err) {
      return {
        eventType: "agent.tool_error",
        mappedState: "error",
        summary: `Error pada ${toolName ?? "tool"}${detail}`,
        targetRoleId: null,
        toolName,
        error: err
      };
    }
    return {
      eventType: "agent.tool_finished",
      mappedState: "thinking",
      summary: toolName ? `Selesai ${toolName}${detail}` : "Langkah selesai",
      targetRoleId: null,
      toolName,
      error: null
    };
  }

  if (hook === "PostInvocation") {
    return {
      eventType: "agent.post_invocation",
      mappedState: "thinking",
      summary: "Menyusun langkah berikutnya...",
      targetRoleId: null,
      toolName: null,
      error: null
    };
  }

  if (hook === "Stop") {
    if (payload.terminationReason === "ERROR" || err) {
      return {
        eventType: "agent.stopped_error",
        mappedState: "error",
        summary: "Sesi berhenti karena error",
        targetRoleId: null,
        toolName: null,
        error: err ?? payload.terminationReason ?? "ERROR"
      };
    }
    return {
      eventType: "agent.completed",
      mappedState: "done",
      summary: "Tugas selesai!",
      targetRoleId: null,
      toolName: null,
      error: null
    };
  }

  return {
    eventType: "agent.unknown_event",
    mappedState: "thinking",
    summary: `Event: ${hook}`,
    targetRoleId: null,
    toolName,
    error: err
  };
}
