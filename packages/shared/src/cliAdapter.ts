import type { AgyHookPayload } from "./types.js";

export type SupportedCli = "agy" | "claude" | "codex" | "gemini" | "generic";

/**
 * Normalizes hook/telemetry payloads from Claude Code, Codex, Gemini CLI, or generic tools
 * into the canonical AgyHookPayload shape (0 LLM tokens, pure deterministic mapping).
 */
export function normalizeCliHookPayload(
  cli: string,
  raw: Record<string, unknown>
): AgyHookPayload {
  const kind = cli.toLowerCase();
  if (kind === "agy") {
    return raw as unknown as AgyHookPayload;
  }

  // Claude Code hook format: { hook_event_name, session_id, tool_name, tool_input, error }
  if (kind === "claude") {
    const rawEvt = String(raw.hook_event_name ?? raw.event ?? "PreToolUse");
    const toolName = typeof raw.tool_name === "string" ? raw.tool_name : undefined;
    const toolInput =
      raw.tool_input && typeof raw.tool_input === "object"
        ? (raw.tool_input as Record<string, unknown>)
        : {};
    const filePath =
      (typeof toolInput.file_path === "string" && toolInput.file_path) ||
      (typeof toolInput.path === "string" && toolInput.path) ||
      undefined;

    const normalizedTool = toolName
      ? toolName.toLowerCase().replace("bash", "run_command").replace("read", "read_file").replace("edit", "edit_file").replace("write", "write_file")
      : undefined;

    return {
      hookEventName: rawEvt,
      conversationId: typeof raw.session_id === "string" ? raw.session_id : undefined,
      lastUserInput: typeof raw.prompt === "string" ? raw.prompt : undefined,
      error: typeof raw.error === "string" ? raw.error : undefined,
      fullyIdle: rawEvt === "Stop",
      toolCall: normalizedTool
        ? {
            name: normalizedTool,
            args: {
              ...toolInput,
              ...(filePath ? { Path: filePath } : {})
            }
          }
        : undefined
    };
  }

  // Codex / Gemini CLI / Generic universal payload
  const evt = String(raw.hookEventName ?? raw.event ?? "PreToolUse");
  const toolName = typeof raw.toolName === "string" ? raw.toolName : typeof raw.tool === "string" ? raw.tool : undefined;
  const filePath = typeof raw.file === "string" ? raw.file : typeof raw.path === "string" ? raw.path : undefined;
  const roleTag = typeof raw.roleId === "string" ? `[role:${raw.roleId}] ` : "";
  const msg = typeof raw.message === "string" ? raw.message : "";

  return {
    hookEventName: evt,
    conversationId:
      typeof raw.conversationId === "string"
        ? raw.conversationId
        : typeof raw.sessionId === "string"
          ? raw.sessionId
          : `${kind}-session`,
    lastUserInput: `${roleTag}${msg}`.trim() || undefined,
    error: typeof raw.error === "string" ? raw.error : undefined,
    fullyIdle: evt === "Stop",
    toolCall: toolName
      ? {
          name: toolName,
          args: {
            ...(filePath ? { Path: filePath } : {}),
            ...(typeof raw.command === "string" ? { CommandLine: raw.command } : {})
          }
        }
      : undefined
  };
}
