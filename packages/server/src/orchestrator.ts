import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractMentionedPaths,
  redactString,
  type EffortLevel,
  type MissionStep,
  type TaskRun
} from "@vo/shared";
import type { OfficeStore } from "./store.js";

const __orchDir = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_APP_ROOT = path.resolve(__orchDir, "..", "..", "..");

function resolveExistingDirs(rawPaths: string[]): { found: string[]; missing: string[] } {
  const found: string[] = [];
  const missing: string[] = [];
  for (const raw of rawPaths) {
    const candidates: string[] = [];
    if (raw.startsWith("~/")) {
      candidates.push(path.join(os.homedir(), raw.slice(2)));
    } else {
      candidates.push(raw);
      // Common shortcut: user writes "/Project/kuratorku" meaning "$HOME/Project/kuratorku"
      if (raw.startsWith("/")) {
        candidates.push(path.join(os.homedir(), raw.slice(1)));
      }
    }
    const hit = candidates.find((c) => {
      try {
        return fs.existsSync(c) && fs.statSync(c).isDirectory();
      } catch {
        return false;
      }
    });
    if (hit) {
      if (!found.includes(hit)) found.push(hit);
    } else {
      missing.push(raw);
    }
  }
  return { found, missing };
}

function readTranscriptFallback(conversationId: string): string | null {
  try {
    const file = path.join(
      os.homedir(),
      ".gemini",
      "antigravity-cli",
      "brain",
      conversationId,
      ".system_generated",
      "logs",
      "transcript.jsonl"
    );
    if (!fs.existsSync(file)) return null;
    const lines = fs.readFileSync(file, "utf-8").split("\n").filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      const entry = JSON.parse(lines[i]) as Record<string, unknown>;
      if (typeof entry.content === "string" && entry.content.trim() && entry.source === "MODEL") {
        return redactString(entry.content.trim()).slice(0, 8000);
      }
      if (typeof entry.error === "string" && entry.error.trim()) {
        return `[Error] ${redactString(entry.error.trim())}`;
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return null;
}

export interface DispatchTaskInput {
  clientRequestId?: string;
  roleId: string;
  prompt: string;
  routingReason?: string;
  extraDirs?: string[];
  conversationId?: string;
  model?: string;
  effort?: EffortLevel;
  onComplete?: (task: TaskRun) => void;
}

export class TaskOrchestrator {
  private readonly workspaceRoot: string;
  private readonly store: OfficeStore;
  private readonly onBroadcast: (msg: unknown) => void;
  private readonly activeProcesses = new Map<string, ChildProcess>();

  constructor(workspaceRoot: string, store: OfficeStore, onBroadcast: (msg: unknown) => void) {
    this.workspaceRoot = workspaceRoot;
    this.store = store;
    this.onBroadcast = onBroadcast;
  }

  public dispatchTask(input: DispatchTaskInput): { task: TaskRun; deduplicated: boolean } {
    const clientRequestId = input.clientRequestId?.trim() || crypto.randomUUID();
    const existing = this.store.findTaskByClientRequestId(clientRequestId);
    if (existing) {
      return { task: existing, deduplicated: true };
    }

    const role = this.store.getRole(input.roleId);
    if (!role) {
      throw new Error(`ROLE_NOT_FOUND:${input.roleId}`);
    }

    const promptText = input.prompt.trim();
    if (!promptText) {
      throw new Error("EMPTY_PROMPT");
    }

    const taskId = `task_${crypto.randomBytes(6).toString("hex")}`;
    const model = input.model?.trim() || role.defaultModel || "default";
    const effort = input.effort || role.defaultEffort || "low";

    const mentionedPaths = input.extraDirs?.length ? input.extraDirs : extractMentionedPaths(promptText);
    const { found: extraDirs, missing: missingDirs } = resolveExistingDirs(mentionedPaths);

    const initialLogs: NonNullable<TaskRun["logs"]> = [];
    const nowIso = new Date().toISOString();
    initialLogs.push({
      ts: nowIso,
      kind: "route",
      text: input.routingReason || `Ditugaskan langsung ke ${role.name} (${role.roleId}).`
    });
    if (extraDirs.length > 0) {
      initialLogs.push({
        ts: nowIso,
        kind: "info",
        text: `Menambahkan akses direktori (--add-dir): ${extraDirs.join(", ")}`
      });
    }
    if (missingDirs.length > 0) {
      initialLogs.push({
        ts: nowIso,
        kind: "stderr",
        text: `Path tidak ditemukan di disk: ${missingDirs.join(", ")} (cek ejaan path folder)`
      });
    }

    const task: TaskRun = {
      taskId,
      clientRequestId,
      roleId: role.roleId,
      conversationId: input.conversationId?.trim() || null,
      prompt: redactString(promptText),
      routingReason: input.routingReason ?? `Ditugaskan ke ${role.name}`,
      extraDirs,
      model,
      effort,
      status: "running",
      pid: null,
      startedAt: nowIso,
      finishedAt: null,
      summary: null,
      outputLog: "",
      logs: initialLogs,
      filesTouched: [],
      errorMessage: null,
      totalTokens: null
    };
    this.store.upsertTask(task);

    // Compact role context (token-efficient: loads from workspace or falls back to VirtualOfficeAI default skills)
    const wsSkillAbs = path.join(this.workspaceRoot, role.skillPath);
    const appSkillAbs = path.join(DEFAULT_APP_ROOT, role.skillPath);
    const skillAbs = fs.existsSync(wsSkillAbs) ? wsSkillAbs : appSkillAbs;
    let rolePrompt = `[role:${role.roleId}] `;
    if (fs.existsSync(skillAbs)) {
      const skillContent = fs.readFileSync(skillAbs, "utf-8").slice(0, 2000);
      rolePrompt += `Ikuti SOP role ${role.name} berikut secara ringkas:\n${skillContent}\n\nTugas:\n${promptText}`;
    } else {
      rolePrompt += `Berperan sebagai ${role.name} (${role.title}). Tugas:\n${promptText}`;
    }

    const args = [
      "-p",
      rolePrompt,
      "--output-format",
      "stream-json",
      "--mode",
      role.executionMode,
      "--print-timeout",
      `${role.maxTimeoutSec}s`
    ];
    for (const dir of extraDirs) {
      args.push("--add-dir", dir);
    }
    if (model && model !== "auto" && model !== "default") {
      args.push("--model", model);
    }
    if (effort) {
      args.push("--effort", effort);
    }
    if (task.conversationId) {
      args.push("--conversation", task.conversationId);
    }

    this.store.appendTaskLog(
      taskId,
      "info",
      `Menjalankan agy (mode: ${role.executionMode}, effort: ${effort}, cwd: ${path.basename(this.workspaceRoot)})`
    );

    const startEvt = this.store.recordCustomEvent(
      role.roleId,
      "orchestrator.task_started",
      "thinking",
      `Menerima tugas (${model}/${effort})...`,
      { source: "orchestrator", taskId }
    );
    this.onBroadcast({ type: "event", data: startEvt.event, agent: startEvt.agent });
    this.onBroadcast({ type: "task_updated", data: task });

    const child = spawn("agy", args, {
      cwd: this.workspaceRoot,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env }
    });
    task.pid = child.pid ?? null;
    this.activeProcesses.set(taskId, child);

    let stdoutBuffer = "";
    let lastSummary = "";
    let stderrText = "";
    let lastStreamPushAt = 0;

    const processLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        const resultObj =
          parsed.result && typeof parsed.result === "object"
            ? (parsed.result as Record<string, unknown>)
            : null;
        const stepObj =
          parsed.step_update && typeof parsed.step_update === "object"
            ? (parsed.step_update as Record<string, unknown>)
            : null;

        const convId =
          (typeof parsed.conversationId === "string" && parsed.conversationId) ||
          (typeof parsed.conversation_id === "string" && parsed.conversation_id) ||
          (typeof resultObj?.conversation_id === "string" && resultObj.conversation_id) ||
          (typeof stepObj?.conversation_id === "string" && stepObj.conversation_id) ||
          null;
        if (convId && !task.conversationId) {
          task.conversationId = convId;
          this.store.bindConversationToRole(convId, role.roleId);
          this.store.appendTaskLog(taskId, "info", `Sesi agy aktif (conversation: ${convId.slice(0, 8)}...)`);
          this.onBroadcast({ type: "task_updated", data: task });
        }

        if (stepObj && typeof stepObj.step_type === "string" && stepObj.step_type !== "user_input") {
          const stState = typeof stepObj.state === "string" ? stepObj.state : "";
          if (stepObj.step_type !== "agent_response") {
            this.store.appendTaskLog(taskId, "tool", `Step #${stepObj.step_index ?? "?"}: ${stepObj.step_type} (${stState})`);
            this.onBroadcast({ type: "task_updated", data: task });
          }
        }

        if (stepObj && typeof stepObj.text_delta === "string" && stepObj.text_delta) {
          const nextLog = (task.outputLog ?? "") + redactString(stepObj.text_delta);
          task.outputLog = nextLog.slice(-8000);
          const nowMs = Date.now();
          if (nowMs - lastStreamPushAt >= 280) {
            lastStreamPushAt = nowMs;
            this.store.upsertTask(task);
            this.onBroadcast({ type: "task_updated", data: task });
          }
        }

        if (stepObj && typeof stepObj.error === "string" && stepObj.error) {
          const errText = redactString(stepObj.error);
          this.store.appendTaskLog(taskId, "error", errText);
          task.errorMessage = errText.slice(0, 400);
          this.onBroadcast({ type: "task_updated", data: task });
        }

        if (resultObj && typeof resultObj.error === "string" && resultObj.error) {
          task.errorMessage = redactString(resultObj.error).slice(0, 400);
          if (!task.outputLog) {
            task.outputLog = `[Error] ${task.errorMessage}`;
          }
        }

        const usageObj =
          (resultObj?.usage && typeof resultObj.usage === "object"
            ? (resultObj.usage as Record<string, unknown>)
            : null) ||
          (stepObj?.usage && typeof stepObj.usage === "object"
            ? (stepObj.usage as Record<string, unknown>)
            : null);
        if (usageObj && typeof usageObj.total_tokens === "number") {
          task.totalTokens = usageObj.total_tokens;
        }
        const textCandidate =
          (typeof resultObj?.response === "string" && resultObj.response) ||
          (typeof parsed.result === "string" && parsed.result) ||
          (typeof parsed.text === "string" && parsed.text) ||
          (typeof parsed.message === "string" && parsed.message);
        if (textCandidate) {
          lastSummary = redactString(textCandidate).slice(0, 400);
          if (!task.outputLog) {
            task.outputLog = redactString(textCandidate).slice(0, 8000);
          }
        }
      } catch {
        // Ignore non-JSON lines defensively (TR-02)
      }
    };

    child.stdout?.on("data", (chunk: Buffer) => {
      stdoutBuffer += chunk.toString("utf-8");
      const lines = stdoutBuffer.split("\n");
      stdoutBuffer = lines.pop() ?? "";
      for (const line of lines) {
        processLine(line);
      }
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      const clean = redactString(chunk.toString("utf-8")).trim();
      if (!clean) return;
      stderrText += (stderrText ? "\n" : "") + clean.slice(0, 500);
      this.store.appendTaskLog(taskId, "stderr", clean);
      this.onBroadcast({ type: "task_updated", data: task });
    });

    child.on("error", (err) => {
      this.activeProcesses.delete(taskId);
      task.status = "failed";
      task.finishedAt = new Date().toISOString();
      task.errorMessage = redactString(err.message);
      this.store.upsertTask(task);
      const evt = this.store.recordCustomEvent(
        role.roleId,
        "orchestrator.task_failed",
        "error",
        "Gagal menjalankan agy CLI",
        { source: "orchestrator", taskId, error: task.errorMessage }
      );
      this.onBroadcast({ type: "event", data: evt.event, agent: evt.agent });
      this.onBroadcast({ type: "task_updated", data: task });
      input.onComplete?.(task);
    });

    child.on("close", (code) => {
      if (stdoutBuffer.trim()) {
        processLine(stdoutBuffer);
        stdoutBuffer = "";
      }
      this.activeProcesses.delete(taskId);
      if (task.status === "cancelled") return;
      task.finishedAt = new Date().toISOString();
      if (code === 0) {
        if (!task.outputLog && task.conversationId) {
          const fallback = readTranscriptFallback(task.conversationId);
          if (fallback) task.outputLog = fallback;
        }
        task.status = "completed";
        task.summary = lastSummary || task.outputLog?.slice(0, 300) || "Tugas selesai.";
        this.store.appendTaskLog(
          taskId,
          "info",
          `Selesai (exit 0${task.totalTokens ? `, ${task.totalTokens.toLocaleString("id-ID")} token` : ""}).`
        );
        this.store.upsertTask(task);
        const evt = this.store.recordCustomEvent(
          role.roleId,
          "orchestrator.task_completed",
          "done",
          "Tugas selesai!",
          { source: "orchestrator", taskId, conversationId: task.conversationId }
        );
        this.onBroadcast({ type: "event", data: evt.event, agent: evt.agent });
      } else {
        task.status = "failed";
        task.errorMessage = stderrText || `agy exited with code ${code}`;
        this.store.upsertTask(task);
        const evt = this.store.recordCustomEvent(
          role.roleId,
          "orchestrator.task_failed",
          "error",
          `Error (exit ${code ?? "?"})`,
          { source: "orchestrator", taskId, error: task.errorMessage }
        );
        this.onBroadcast({ type: "event", data: evt.event, agent: evt.agent });
      }
      this.onBroadcast({ type: "task_updated", data: task });
      input.onComplete?.(task);
    });

    return { task, deduplicated: false };
  }

  /**
   * Executes a multi-role Team Mission sequentially (with 1.5s spacing) so agy local server
   * never hits concurrent conversation startup race conditions, and each role receives a short
   * context summary from the previous step.
   */
  public executeMissionSequential(steps: MissionStep[]): TaskRun[] {
    const validSteps = steps.filter((s) => this.store.getRole(s.roleId) && s.prompt?.trim());
    if (validSteps.length === 0) return [];

    const firstTasks: TaskRun[] = [];
    const runAt = (idx: number, prevSummary: string) => {
      if (idx >= validSteps.length) return;
      const st = validSteps[idx];
      const prevRole = idx > 0 ? validSteps[idx - 1].roleId : "pm";

      if (st.roleId !== prevRole && this.store.getRole(prevRole)) {
        const handoff = this.store.ingestAgyHook(
          {
            hookEventName: "PreToolUse",
            lastUserInput: `[role:${prevRole}]`,
            toolCall: { name: "send_message", args: { Role: st.roleId, Message: st.title } }
          },
          "orchestrator",
          { roleId: prevRole }
        );
        this.onBroadcast({ type: "event", data: handoff.event, agent: handoff.agent });
      }

      const contextPrefix = prevSummary
        ? `Ringkasan langkah sebelumnya (${prevRole}):\n${prevSummary.slice(0, 600)}\n\n`
        : "";

      const { task } = this.dispatchTask({
        roleId: st.roleId,
        prompt: `${contextPrefix}${st.prompt}`,
        routingReason: st.routingReason,
        extraDirs: st.extraDirs,
        effort: st.effort,
        onComplete: (doneTask) => {
          if (doneTask.status === "cancelled") return;
          const nextSummary = doneTask.summary || doneTask.outputLog?.slice(0, 600) || "";
          const t = setTimeout(() => runAt(idx + 1, nextSummary), 1500);
          t.unref();
        }
      });
      if (idx === 0) firstTasks.push(task);
    };

    runAt(0, "");
    return firstTasks;
  }

  public cancelTask(taskId: string): TaskRun | null {
    const task = this.store.getTask(taskId);
    if (!task) return null;
    const child = this.activeProcesses.get(taskId);
    if (child && !child.killed) {
      child.kill("SIGTERM");
      const killTimer = setTimeout(() => {
        if (!child.killed) child.kill("SIGKILL");
      }, 5000);
      killTimer.unref();
      this.activeProcesses.delete(taskId);
    }
    task.status = "cancelled";
    task.finishedAt = new Date().toISOString();
    this.store.upsertTask(task);
    const evt = this.store.recordCustomEvent(
      task.roleId,
      "orchestrator.task_cancelled",
      "idle",
      "Tugas dibatalkan",
      { source: "orchestrator", taskId }
    );
    this.onBroadcast({ type: "event", data: evt.event, agent: evt.agent });
    this.onBroadcast({ type: "task_updated", data: task });
    return task;
  }

  public shutdownAll(): void {
    for (const [taskId, child] of this.activeProcesses.entries()) {
      if (!child.killed) {
        child.kill("SIGTERM");
      }
      this.activeProcesses.delete(taskId);
    }
  }
}
