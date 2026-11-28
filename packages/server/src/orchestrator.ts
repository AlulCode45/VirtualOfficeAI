import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  analyzeAndRoutePrompt,
  detectAgentQuestion,
  extractMentionedPaths,
  generateTaskGroupTitle,
  redactString,
  type EffortLevel,
  type MissionStep,
  type ModelOption,
  type RoleProfile,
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

/**
 * Parses and validates JSON output from the AI Router into concrete MissionSteps.
 * Returns null if invalid so the caller can gracefully fall back to deterministic routing.
 */
export function parseAiRoutingJson(
  rawText: string,
  roles: RoleProfile[],
  fallbackPrompt: string,
  defaultEffort: EffortLevel
): { groupTitle: string; routingReason: string; steps: MissionStep[] } | null {
  try {
    const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1] : rawText;
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start === -1 || end <= start) return null;

    const parsed = JSON.parse(candidate.slice(start, end + 1)) as {
      groupTitle?: unknown;
      routingReason?: unknown;
      steps?: Array<{
        roleId?: unknown;
        title?: unknown;
        prompt?: unknown;
        effort?: unknown;
      }>;
    };

    const available = new Set(roles.map((r) => r.roleId));
    const fallbackRole = available.has("pm") ? "pm" : (roles[0]?.roleId ?? "pm");
    const groupTitle =
      typeof parsed.groupTitle === "string" && parsed.groupTitle.trim()
        ? parsed.groupTitle.trim().slice(0, 72)
        : generateTaskGroupTitle(fallbackPrompt);
    const routingReason =
      typeof parsed.routingReason === "string" && parsed.routingReason.trim()
        ? parsed.routingReason.trim()
        : "AI Router menentukan pembagian tugas berdasarkan analisis prompt.";

    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) return null;

    const validEfforts = new Set<EffortLevel>(["low", "medium", "high"]);
    const steps: MissionStep[] = parsed.steps.slice(0, 5).map((s, idx) => {
      const roleId = typeof s.roleId === "string" && available.has(s.roleId) ? s.roleId : fallbackRole;
      const title =
        typeof s.title === "string" && s.title.trim() ? s.title.trim() : `Langkah ${idx + 1} (${roleId.toUpperCase()})`;
      const prompt = typeof s.prompt === "string" && s.prompt.trim() ? s.prompt.trim() : fallbackPrompt;
      const effort =
        typeof s.effort === "string" && validEfforts.has(s.effort as EffortLevel)
          ? (s.effort as EffortLevel)
          : defaultEffort;
      return { roleId, title, prompt, effort, routingReason, groupTitle };
    });

    return { groupTitle, routingReason, steps };
  } catch {
    return null;
  }
}

export interface DispatchTaskInput {
  clientRequestId?: string;
  groupId?: string;
  groupTitle?: string;
  stepTitle?: string;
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
  private readonly pausedPipelines = new Map<string, { steps: MissionStep[]; nextIndex: number }>();
  private cachedModels: { at: number; models: ModelOption[] } | null = null;

  constructor(workspaceRoot: string, store: OfficeStore, onBroadcast: (msg: unknown) => void) {
    this.workspaceRoot = workspaceRoot;
    this.store = store;
    this.onBroadcast = onBroadcast;
  }

  /**
   * Queries `agy models` to dynamically list models available on this machine (cached 5 min).
   */
  public async listAvailableModels(forceRefresh = false): Promise<ModelOption[]> {
    if (!forceRefresh && this.cachedModels && Date.now() - this.cachedModels.at < 5 * 60_000) {
      return this.cachedModels.models;
    }
    const settings = this.store.getSettings();
    const cli = process.env.VO_AGY_BIN || settings.cliBin || "agy";
    const models: ModelOption[] = [{ id: "default", label: "Default (Ikuti konfigurasi CLI)" }];

    await new Promise<void>((resolve) => {
      const child = spawn(cli, ["models"], {
        cwd: this.workspaceRoot,
        stdio: ["ignore", "pipe", "ignore"]
      });
      let out = "";
      const timer = setTimeout(() => {
        if (!child.killed) child.kill("SIGTERM");
        resolve();
      }, 8000);
      timer.unref();
      child.stdout.on("data", (chunk: Buffer) => {
        out += chunk.toString("utf-8");
      });
      child.on("error", () => {
        clearTimeout(timer);
        resolve();
      });
      child.on("close", () => {
        clearTimeout(timer);
        const clean = out.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "");
        for (const rawLine of clean.split(/\r?\n/)) {
          const line = rawLine.replace(/^.*\r/, "").trim();
          const m = line.match(/^([a-z0-9][a-z0-9._-]+)(?:\t+|\s{2,})(.+)$/i);
          if (m && !models.some((x) => x.id === m[1])) {
            models.push({ id: m[1].trim(), label: m[2].trim() });
          }
        }
        resolve();
      });
    });

    this.cachedModels = { at: Date.now(), models };
    return models;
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

    const settings = this.store.getSettings();
    const taskId = `task_${crypto.randomBytes(6).toString("hex")}`;
    const roleModel = role.defaultModel && role.defaultModel !== "default" && role.defaultModel !== "auto" ? role.defaultModel : "";
    const model = input.model?.trim() || roleModel || settings.defaultModel || "default";
    const effort = input.effort || role.defaultEffort || settings.defaultEffort || "low";
    const executionMode = settings.executionMode || role.executionMode || "auto";

    const mentionedPaths = Array.from(
      new Set([...(settings.extraDirs ?? []), ...(input.extraDirs?.length ? input.extraDirs : extractMentionedPaths(promptText))])
    );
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
      groupId: input.groupId || `grp_${crypto.randomBytes(4).toString("hex")}`,
      groupTitle: input.groupTitle || generateTaskGroupTitle(promptText),
      stepTitle: input.stepTitle || `${role.name} (${role.roleId.toUpperCase()})`,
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

    // Compact role context + Shared Team Memory (only on new conversations; resumed --conversation already has full history)
    const wsSkillAbs = path.join(this.workspaceRoot, role.skillPath);
    const appSkillAbs = path.join(DEFAULT_APP_ROOT, role.skillPath);
    const skillAbs = fs.existsSync(wsSkillAbs) ? wsSkillAbs : appSkillAbs;
    const sharedCtx = !task.conversationId
      ? this.store.getSharedContextBrief({ excludeTaskId: taskId, maxTasks: 2, maxChars: 1200 })
      : { text: "", count: 0 };
    if (sharedCtx.count > 0) {
      this.store.appendTaskLog(
        taskId,
        "info",
        `🧠 Membawa Shared Context Tim dari ${sharedCtx.count} tugas sebelumnya (SQLite).`
      );
    }
    const sharedBlock = sharedCtx.text ? `\n\n${sharedCtx.text}\n\nGunakan konteks tim di atas jika relevan dengan tugas berikut.` : "";

    let rolePrompt = `[role:${role.roleId}] `;
    if (fs.existsSync(skillAbs)) {
      const skillContent = fs.readFileSync(skillAbs, "utf-8").slice(0, 2000);
      rolePrompt += `Ikuti SOP role ${role.name} berikut secara ringkas:\n${skillContent}${sharedBlock}\n\nTugas:\n${promptText}`;
    } else {
      rolePrompt += `Berperan sebagai ${role.name} (${role.title}).${sharedBlock}\n\nTugas:\n${promptText}`;
    }

    const args = ["-p", rolePrompt, "--output-format", "stream-json"];
    const taskTimeoutSec = settings.taskTimeoutSec ?? 0;
    if (taskTimeoutSec > 0) {
      args.push("--print-timeout", `${taskTimeoutSec}s`);
    }
    // Only pass --mode when explicitly plan or accept-edits (omitting avoids "auto not available" warnings)
    if (executionMode === "plan" || executionMode === "accept-edits") {
      args.push("--mode", executionMode);
    }
    for (const dir of extraDirs) {
      args.push("--add-dir", dir);
    }
    if (settings.useSandbox) {
      args.push("--sandbox");
    }
    if (settings.autoApproveCommands) {
      args.push("--dangerously-skip-permissions");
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

    const cli = process.env.VO_AGY_BIN || settings.cliBin || "agy";
    this.store.appendTaskLog(
      taskId,
      "info",
      `Menjalankan ${cli} (model: ${model}, mode: ${executionMode}, effort: ${effort}, cwd: ${path.basename(this.workspaceRoot)})`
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

    const spawnAttempt = (attempt: number) => {
      if (task.status === "cancelled") return;
      const child = spawn(cli, args, {
        cwd: this.workspaceRoot,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env }
      });
      task.pid = child.pid ?? null;
      this.activeProcesses.set(taskId, child);

      let stdoutBuffer = "";
      let lastSummary = "";
      let stderrText = "";
      let resultFailed = false;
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
            // Skip noisy generic tool ACTIVE/DONE frames because PostToolUse hook already logs exact tool + filename
            if (stepObj.step_type !== "agent_response" && stepObj.step_type !== "tool") {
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

          if (resultObj && (resultObj.status === "ERROR" || (typeof resultObj.error === "string" && resultObj.error))) {
            resultFailed = true;
            const errStr =
              typeof resultObj.error === "string" && resultObj.error.trim()
                ? redactString(resultObj.error).slice(0, 400)
                : "CLI mengembalikan status ERROR";
            task.errorMessage = errStr;
            this.store.appendTaskLog(taskId, "error", errStr);
            if (!task.outputLog) {
              task.outputLog = `[Error] ${errStr}`;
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

        // Auto-retry transient agy backend startup collision ("empty conversation id")
        const combinedErr = `${task.errorMessage ?? ""} ${stderrText}`;
        const isTransientStartErr = /empty conversation id|failed to start conversation/i.test(combinedErr);
        if ((code !== 0 || resultFailed) && isTransientStartErr && attempt < 2) {
          const delayMs = attempt === 0 ? 3000 : 5000;
          task.errorMessage = null;
          task.outputLog = "";
          task.finishedAt = null;
          task.status = "running";
          this.store.appendTaskLog(
            taskId,
            "info",
            `agy backend sibuk (empty conversation id) — retry otomatis ${attempt + 1}/2 dalam ${delayMs / 1000} detik...`
          );
          this.store.upsertTask(task);
          this.onBroadcast({ type: "task_updated", data: task });
          const retryTimer = setTimeout(() => spawnAttempt(attempt + 1), delayMs);
          retryTimer.unref();
          return;
        }

        task.finishedAt = new Date().toISOString();
        if (code === 0 && !resultFailed) {
          if (!task.outputLog && task.conversationId) {
            const fallback = readTranscriptFallback(task.conversationId);
            if (fallback) task.outputLog = fallback;
          }
          const detected = detectAgentQuestion(task.outputLog ?? "");
          const usedAskTool = (task.logs ?? []).some((l) => /ask_question|notify_user/i.test(l.text));

          if (detected.isQuestion || usedAskTool) {
            task.status = "waiting_input";
            task.pendingQuestion = detected.question || "Agent membutuhkan jawaban atau konfirmasi darimu.";
            task.quickReplies = detected.quickReplies;
            task.summary = `✋ Menunggu jawabanmu: ${task.pendingQuestion.slice(0, 220)}`;
            this.store.appendTaskLog(taskId, "route", `✋ Agent menunggu jawaban user: ${task.pendingQuestion.slice(0, 160)}`);
            this.store.upsertTask(task);
            const evt = this.store.recordCustomEvent(
              role.roleId,
              "orchestrator.waiting_input",
              "waiting_approval",
              "✋ Butuh jawabanmu...",
              { source: "orchestrator", taskId, conversationId: task.conversationId }
            );
            this.onBroadcast({ type: "event", data: evt.event, agent: evt.agent });
          } else {
            task.status = "completed";
            task.pendingQuestion = null;
            task.quickReplies = [];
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
          }
        } else {
          task.status = "failed";
          task.errorMessage = task.errorMessage || stderrText || `agy exited with code ${code}`;
          this.store.appendTaskLog(taskId, "error", task.errorMessage);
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
    };

    spawnAttempt(0);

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

    const sharedGroupId = validSteps[0].groupId || `grp_${crypto.randomBytes(4).toString("hex")}`;
    const sharedGroupTitle = validSteps[0].groupTitle || generateTaskGroupTitle(validSteps[0].prompt);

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
        groupId: st.groupId || sharedGroupId,
        groupTitle: st.groupTitle || sharedGroupTitle,
        stepTitle: st.title,
        prompt: `${contextPrefix}${st.prompt}`,
        routingReason: st.routingReason,
        extraDirs: st.extraDirs,
        effort: st.effort,
        onComplete: (doneTask) => {
          if (doneTask.status === "cancelled") return;
          // Pause pipeline automatically when the agent is waiting for user input!
          if (doneTask.status === "waiting_input" && idx + 1 < validSteps.length) {
            this.pausedPipelines.set(doneTask.taskId, { steps: validSteps, nextIndex: idx + 1 });
            doneTask.pendingNextSteps = validSteps.length - (idx + 1);
            this.store.appendTaskLog(
              doneTask.taskId,
              "info",
              `⏸ Pipeline dijeda (${doneTask.pendingNextSteps} langkah berikutnya menunggu jawabanmu).`
            );
            this.store.upsertTask(doneTask);
            this.onBroadcast({ type: "task_updated", data: doneTask });
            return;
          }
          if (doneTask.status !== "completed") return;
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

  /**
   * Resumes an agent's conversation (`agy --conversation <id>`) with the user's answer
   * and automatically continues any paused downstream pipeline steps once finished.
   */
  public replyToTask(
    originalTaskId: string,
    replyText: string
  ): { task: TaskRun; resumedPipelineSteps: number } {
    const original = this.store.getTask(originalTaskId);
    if (!original) {
      throw new Error(`TASK_NOT_FOUND:${originalTaskId}`);
    }
    const cleanReply = replyText.trim();
    if (!cleanReply) {
      throw new Error("EMPTY_REPLY");
    }

    // Mark original task as answered/completed
    const paused = this.pausedPipelines.get(originalTaskId);
    this.pausedPipelines.delete(originalTaskId);
    original.status = "completed";
    original.pendingQuestion = null;
    original.quickReplies = [];
    original.pendingNextSteps = 0;
    this.store.appendTaskLog(originalTaskId, "info", `💬 User membalas: ${cleanReply.slice(0, 200)}`);
    this.store.upsertTask(original);
    this.onBroadcast({ type: "task_updated", data: original });

    const followUpPrompt = original.conversationId
      ? cleanReply
      : `Melanjutkan diskusi sebelumnya.\nRingkasan output sebelumnya:\n${(original.outputLog ?? "").slice(-800)}\n\nJawaban / arahan user:\n${cleanReply}`;

    const remainingSteps = paused ? paused.steps.slice(paused.nextIndex) : [];

    const { task: resumedTask } = this.dispatchTask({
      roleId: original.roleId,
      groupId: original.groupId ?? undefined,
      groupTitle: original.groupTitle ?? undefined,
      stepTitle: `💬 Balasan & Lanjutan (${original.roleId.toUpperCase()})`,
      conversationId: original.conversationId ?? undefined,
      prompt: followUpPrompt,
      routingReason: `💬 Melanjutkan sesi ${original.roleId.toUpperCase()} dengan jawaban user`,
      extraDirs: original.extraDirs,
      model: original.model,
      effort: original.effort,
      onComplete: (doneTask) => {
        if (remainingSteps.length === 0 || doneTask.status === "cancelled") return;
        if (doneTask.status === "waiting_input") {
          this.pausedPipelines.set(doneTask.taskId, { steps: remainingSteps, nextIndex: 0 });
          doneTask.pendingNextSteps = remainingSteps.length;
          this.store.upsertTask(doneTask);
          this.onBroadcast({ type: "task_updated", data: doneTask });
          return;
        }
        if (doneTask.status === "completed") {
          const prevSummary = doneTask.summary || doneTask.outputLog?.slice(0, 600) || "";
          const nextWithContext: MissionStep[] = remainingSteps.map((st, i) =>
            i === 0
              ? { ...st, prompt: `Ringkasan langkah sebelumnya (${doneTask.roleId}):\n${prevSummary}\n\n${st.prompt}` }
              : st
          );
          const t = setTimeout(() => this.executeMissionSequential(nextWithContext), 1500);
          t.unref();
        }
      }
    });

    return { task: resumedTask, resumedPipelineSteps: remainingSteps.length };
  }

  /**
   * AI-powered Stage 2 Routing:
   * Uses `agy -p --effort low` to analyze the user's prompt against all available roles (including custom hired roles),
   * streams live routing logs, then executes the resulting role assignment sequentially.
   * Automatically falls back to deterministic `analyzeAndRoutePrompt` if AI CLI fails or times out.
   */
  public dispatchSmartWithAI(
    promptText: string,
    effort?: EffortLevel
  ): { routingTask: TaskRun; detectedPaths: string[] } {
    const settings = this.store.getSettings();
    const effectiveEffort = effort || settings.defaultEffort || "low";
    const routerModel = settings.routerModel || "default";
    const routerEffort = settings.routerEffort || "low";
    const routerTimeoutMs = (settings.routerTimeoutSec || 30) * 1000;
    const roles = this.store.getRoles();
    const routerRoleId = roles.some((r) => r.roleId === "pm") ? "pm" : (roles[0]?.roleId ?? "pm");
    const detectedPaths = Array.from(new Set([...(settings.extraDirs ?? []), ...extractMentionedPaths(promptText)]));
    const { found: extraDirs, missing: missingDirs } = resolveExistingDirs(detectedPaths);
    const nowIso = new Date().toISOString();
    const taskId = `route_${crypto.randomBytes(5).toString("hex")}`;
    const groupId = `grp_${crypto.randomBytes(4).toString("hex")}`;
    const initialGroupTitle = generateTaskGroupTitle(promptText);

    const initialLogs: NonNullable<TaskRun["logs"]> = [
      {
        ts: nowIso,
        kind: "route",
        text: `🧠 AI Router (model: ${routerModel}, effort: ${routerEffort}) sedang menganalisis prompt untuk menentukan role yang paling tepat...`
      }
    ];
    if (extraDirs.length > 0) {
      initialLogs.push({ ts: nowIso, kind: "info", text: `Folder eksternal terdeteksi: ${extraDirs.join(", ")}` });
    }
    if (missingDirs.length > 0) {
      initialLogs.push({
        ts: nowIso,
        kind: "stderr",
        text: `Path tidak ditemukan di disk: ${missingDirs.join(", ")} (akan diteruskan ke analisis agar dilaporkan)`
      });
    }

    const routingTask: TaskRun = {
      taskId,
      groupId,
      groupTitle: initialGroupTitle,
      stepTitle: "🧠 PM AI Router & Pengelompokan",
      clientRequestId: crypto.randomUUID(),
      roleId: routerRoleId,
      conversationId: null,
      prompt: redactString(promptText),
      routingReason: "🧠 AI Router sedang menganalisis prompt & memilih role tim...",
      extraDirs,
      model: routerModel,
      effort: routerEffort,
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
    this.store.upsertTask(routingTask);

    const startEvt = this.store.recordCustomEvent(
      routerRoleId,
      "orchestrator.ai_routing_started",
      "thinking",
      "AI menganalisis assign role...",
      { source: "orchestrator", taskId }
    );
    this.onBroadcast({ type: "event", data: startEvt.event, agent: startEvt.agent });
    this.onBroadcast({ type: "task_updated", data: routingTask });

    const roleCatalog = roles.map((r) => `- "${r.roleId}": ${r.name} (${r.title})`).join("\n");
    const routerSharedCtx = this.store.getSharedContextBrief({ excludeTaskId: taskId, maxTasks: 3, maxChars: 1000 });
    const routerInstruction = [
      `Kamu adalah AI Router untuk Virtual Office AI. Analisis prompt user di bawah dan tentukan role mana yang paling tepat mengerjakannya.`,
      `Daftar role yang tersedia:`,
      roleCatalog,
      ...(routerSharedCtx.text ? [``, routerSharedCtx.text] : []),
      ``,
      `Aturan penting:`,
      `1. Jika prompt berupa analisis, audit, review, riset, atau pertanyaan tentang proyek/kode, cukup assign 1 role yang paling relevan (JANGAN memaksa 4 role sekaligus).`,
      `2. Jika prompt berupa implementasi lintas frontend & backend (fullstack), pecah menjadi beberapa langkah berurutan (maksimal 4 langkah).`,
      `3. Pertahankan path folder asli yang disebut user di dalam prompt langkah.`,
      `4. Berikan "groupTitle" singkat (3-6 kata) yang jelas merangkum apa yang diminta user agar PM bisa mengelompokkan seluruh log di bawah nama tugas tersebut.`,
      `5. Balas HANYA dengan JSON valid tanpa teks tambahan di luar JSON:`,
      `{"groupTitle":"Judul singkat tugas","routingReason":"alasan singkat dalam bahasa yang sama dengan user","steps":[{"roleId":"...","title":"...","prompt":"instruksi spesifik untuk role ini","effort":"${effectiveEffort}"}]}`,
      ``,
      `Prompt user:`,
      promptText
    ].join("\n");

    const cli = process.env.VO_AGY_BIN || settings.cliBin || "agy";
    const routerArgs = [
      "-p",
      routerInstruction,
      "--output-format",
      "stream-json",
      "--mode",
      "plan",
      "--disable-slash-commands",
      "--effort",
      routerEffort,
      "--print-timeout",
      `${settings.routerTimeoutSec || 30}s`
    ];
    if (routerModel && routerModel !== "default" && routerModel !== "auto") {
      routerArgs.push("--model", routerModel);
    }
    const child = spawn(cli, routerArgs, {
      cwd: this.workspaceRoot,
      env: { ...process.env, VO_ROLE: routerRoleId, VO_TASK_ID: taskId },
      stdio: ["ignore", "pipe", "pipe"]
    });
    routingTask.pid = child.pid ?? null;
    this.activeProcesses.set(taskId, child);

    let stdoutBuffer = "";
    let aiText = "";
    let settled = false;

    const finalizeAndExecute = (
      decision: { groupTitle?: string; routingReason: string; steps: MissionStep[] },
      usedFallback: boolean
    ) => {
      if (settled || routingTask.status === "cancelled") return;
      settled = true;
      this.activeProcesses.delete(taskId);

      const finalGroupTitle = decision.groupTitle?.trim() || initialGroupTitle;
      routingTask.groupTitle = finalGroupTitle;

      // Attach groupId, groupTitle, and detected extraDirs to every downstream step
      const stepsWithDirs: MissionStep[] = decision.steps.map((s) => ({
        ...s,
        groupId,
        groupTitle: finalGroupTitle,
        routingReason: decision.routingReason,
        extraDirs: detectedPaths.length > 0 ? detectedPaths : s.extraDirs
      }));

      const roleList = stepsWithDirs.map((s) => s.roleId.toUpperCase()).join(" → ");
      const header = usedFallback ? "⚡ Fallback Router" : "🧠 AI Router";
      routingTask.status = "completed";
      routingTask.finishedAt = new Date().toISOString();
      routingTask.routingReason = `${header}: ${decision.routingReason}`;
      routingTask.summary = `Assign ke: ${roleList} — ${decision.routingReason}`;
      routingTask.outputLog = [
        `### Keputusan Routing (${header})`,
        `- **Alasan**: ${decision.routingReason}`,
        `- **Urutan Assign**: ${roleList}`,
        ``,
        ...stepsWithDirs.map((s, i) => `${i + 1}. **${s.roleId.toUpperCase()}** — ${s.title}`)
      ].join("\n");

      this.store.appendTaskLog(taskId, "route", `${header} selesai → Assign ke: ${roleList}`);
      this.store.upsertTask(routingTask);

      const doneEvt = this.store.recordCustomEvent(
        routerRoleId,
        "orchestrator.ai_routing_completed",
        "done",
        `Assign ke ${roleList}`,
        { source: "orchestrator", taskId }
      );
      this.onBroadcast({ type: "event", data: doneEvt.event, agent: doneEvt.agent });
      this.onBroadcast({ type: "task_updated", data: routingTask });

      // Wait 2.5s before spawning the first assigned role so agy CLI finishes closing the router session cleanly
      const timer = setTimeout(() => {
        this.executeMissionSequential(stepsWithDirs);
      }, 2500);
      timer.unref();
    };

    // Safety timeout so routing never hangs indefinitely
    const routeTimeout = setTimeout(() => {
      if (settled) return;
      if (!child.killed) child.kill("SIGTERM");
      this.store.appendTaskLog(taskId, "stderr", `AI Router timeout (${settings.routerTimeoutSec}s) -> fallback ke rule-based router.`);
      const fb = analyzeAndRoutePrompt(promptText, roles, effectiveEffort);
      finalizeAndExecute({ routingReason: fb.routingReason, steps: fb.steps }, true);
    }, routerTimeoutMs);
    routeTimeout.unref();

    const processLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line) return;
      try {
        const msg = JSON.parse(line) as Record<string, unknown>;
        const resultObj =
          msg.result && typeof msg.result === "object" ? (msg.result as Record<string, unknown>) : null;
        const stepObj =
          msg.step_update && typeof msg.step_update === "object" ? (msg.step_update as Record<string, unknown>) : null;

        const convId =
          (typeof msg.conversation_id === "string" && msg.conversation_id) ||
          (typeof msg.conversationId === "string" && msg.conversationId) ||
          (typeof resultObj?.conversation_id === "string" && resultObj.conversation_id) ||
          (typeof stepObj?.conversation_id === "string" && stepObj.conversation_id) ||
          null;
        if (convId && !routingTask.conversationId) {
          routingTask.conversationId = convId;
        }

        if (stepObj && typeof stepObj.text_delta === "string" && stepObj.text_delta) {
          aiText += stepObj.text_delta;
        }
        if (resultObj && typeof resultObj.response === "string" && resultObj.response.trim()) {
          aiText = resultObj.response.trim();
        } else if (typeof msg.content === "string" && msg.content.trim()) {
          aiText = msg.content.trim();
        } else if (typeof msg.text === "string" && msg.text.trim()) {
          aiText += msg.text;
        }
        if (resultObj && typeof resultObj.error === "string" && resultObj.error.trim()) {
          this.store.appendTaskLog(taskId, "stderr", `AI Router error: ${redactString(resultObj.error).slice(0, 240)}`);
          this.onBroadcast({ type: "task_updated", data: routingTask });
        }
      } catch {
        aiText += line;
      }
    };

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBuffer += chunk.toString("utf-8");
      const lines = stdoutBuffer.split("\n");
      stdoutBuffer = lines.pop() ?? "";
      for (const line of lines) processLine(line);
    });

    child.stderr.on("data", (chunk: Buffer) => {
      const text = redactString(chunk.toString("utf-8")).trim();
      if (text) {
        this.store.appendTaskLog(taskId, "stderr", text.slice(0, 300));
        this.onBroadcast({ type: "task_updated", data: routingTask });
      }
    });

    child.on("error", (err) => {
      clearTimeout(routeTimeout);
      this.store.appendTaskLog(taskId, "stderr", `AI Router CLI error (${err.message}) -> fallback ke rule-based router.`);
      const fb = analyzeAndRoutePrompt(promptText, roles, effectiveEffort);
      finalizeAndExecute({ routingReason: fb.routingReason, steps: fb.steps }, true);
    });

    child.on("close", () => {
      clearTimeout(routeTimeout);
      if (stdoutBuffer.trim()) {
        processLine(stdoutBuffer);
        stdoutBuffer = "";
      }
      if (!aiText.trim() && routingTask.conversationId) {
        const transcript = readTranscriptFallback(routingTask.conversationId);
        if (transcript) aiText = transcript;
      }
      const parsed = parseAiRoutingJson(aiText, roles, promptText, effectiveEffort);
      if (parsed) {
        finalizeAndExecute(parsed, false);
      } else {
        this.store.appendTaskLog(
          taskId,
          "info",
          "Output AI Router tidak berbentuk JSON valid -> fallback ke rule-based router."
        );
        const fb = analyzeAndRoutePrompt(promptText, roles, effectiveEffort);
        finalizeAndExecute({ routingReason: fb.routingReason, steps: fb.steps }, true);
      }
    });

    return { routingTask, detectedPaths };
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
