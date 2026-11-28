import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_OFFICE_SETTINGS,
  type AgentRuntimeState,
  type AgyHookPayload,
  type OfficeEvent,
  type OfficeSettings,
  type OfficeSnapshot,
  type RoleProfile,
  type TaskRun,
  inferRoleIdFromText,
  mapAgyHookToOffice,
  redactValue
} from "@vo/shared";
import { TaskDatabase } from "./taskDb.js";

const MAX_RECENT_EVENTS = 200;
const __storeDir = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_APP_ROOT = path.resolve(__storeDir, "..", "..", "..");

export class OfficeStore {
  private readonly workspaceRoot: string;
  private readonly appRoot: string;
  private readonly dataDir: string;
  private readonly taskDb: TaskDatabase;
  private roles: RoleProfile[] = [];
  private settings: OfficeSettings = { ...DEFAULT_OFFICE_SETTINGS };
  private agents = new Map<string, AgentRuntimeState>();
  private recentEvents: OfficeEvent[] = [];
  private tasks = new Map<string, TaskRun>();
  private conversationToRole = new Map<string, string>();
  private doneTimers = new Map<string, NodeJS.Timeout>();
  private onAgentCooldown?: (agent: AgentRuntimeState) => void;

  public setOnAgentCooldown(cb: (agent: AgentRuntimeState) => void): void {
    this.onAgentCooldown = cb;
  }

  constructor(workspaceRoot: string, dataDir?: string, appRoot?: string) {
    this.workspaceRoot = workspaceRoot;
    this.appRoot = appRoot ?? DEFAULT_APP_ROOT;
    this.dataDir = dataDir ?? path.join(workspaceRoot, ".vo-data");
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.taskDb = new TaskDatabase(this.dataDir);
    for (const savedTask of this.taskDb.loadRecentTasks(60)) {
      this.tasks.set(savedTask.taskId, savedTask);
      if (savedTask.conversationId) {
        this.conversationToRole.set(savedTask.conversationId, savedTask.roleId);
      }
    }
    this.loadSettings();
    this.loadRoles();
  }

  public getStorageMode(): "sqlite" | "json" {
    return this.taskDb.mode;
  }

  public loadSettings(): OfficeSettings {
    const file = path.join(this.dataDir, "settings.json");
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, "utf-8")) as Partial<OfficeSettings>;
        this.settings = {
          ...DEFAULT_OFFICE_SETTINGS,
          ...parsed,
          extraDirs: Array.isArray(parsed.extraDirs)
            ? parsed.extraDirs.filter((d): d is string => typeof d === "string" && d.trim().length > 0)
            : []
        };
        return this.settings;
      } catch {
        // Fallback to defaults if malformed
      }
    }
    this.settings = { ...DEFAULT_OFFICE_SETTINGS };
    return this.settings;
  }

  public getSettings(): OfficeSettings {
    return { ...this.settings, extraDirs: [...this.settings.extraDirs] };
  }

  public saveSettings(patch: Partial<OfficeSettings>): OfficeSettings {
    const validEfforts = new Set(["low", "medium", "high"]);
    const validModes = new Set(["plan", "accept-edits", "auto"]);
    const next: OfficeSettings = {
      defaultModel:
        typeof patch.defaultModel === "string" && patch.defaultModel.trim()
          ? patch.defaultModel.trim()
          : this.settings.defaultModel,
      routerModel:
        typeof patch.routerModel === "string" && patch.routerModel.trim()
          ? patch.routerModel.trim()
          : this.settings.routerModel,
      defaultEffort:
        typeof patch.defaultEffort === "string" && validEfforts.has(patch.defaultEffort)
          ? patch.defaultEffort
          : this.settings.defaultEffort,
      routerEffort:
        typeof patch.routerEffort === "string" && validEfforts.has(patch.routerEffort)
          ? patch.routerEffort
          : this.settings.routerEffort,
      useAiRouter: typeof patch.useAiRouter === "boolean" ? patch.useAiRouter : this.settings.useAiRouter,
      routerTimeoutSec:
        typeof patch.routerTimeoutSec === "number" && Number.isFinite(patch.routerTimeoutSec)
          ? Math.max(10, Math.min(180, Math.round(patch.routerTimeoutSec)))
          : this.settings.routerTimeoutSec,
      taskTimeoutSec:
        typeof patch.taskTimeoutSec === "number" && Number.isFinite(patch.taskTimeoutSec)
          ? Math.max(0, Math.min(3600, Math.round(patch.taskTimeoutSec)))
          : (this.settings.taskTimeoutSec ?? 0),
      executionMode:
        typeof patch.executionMode === "string" && validModes.has(patch.executionMode)
          ? patch.executionMode
          : this.settings.executionMode,
      useSandbox: typeof patch.useSandbox === "boolean" ? patch.useSandbox : Boolean(this.settings.useSandbox),
      autoApproveCommands:
        typeof patch.autoApproveCommands === "boolean"
          ? patch.autoApproveCommands
          : Boolean(this.settings.autoApproveCommands),
      extraDirs: Array.isArray(patch.extraDirs)
        ? Array.from(new Set(patch.extraDirs.map((d) => String(d).trim()).filter(Boolean)))
        : this.settings.extraDirs,
      cliBin:
        typeof patch.cliBin === "string" && /^[a-zA-Z0-9._/-]+$/.test(patch.cliBin.trim())
          ? patch.cliBin.trim()
          : this.settings.cliBin
    };
    this.settings = next;
    try {
      fs.writeFileSync(path.join(this.dataDir, "settings.json"), JSON.stringify(next, null, 2) + "\n", "utf-8");
    } catch {
      // Non-fatal
    }
    return this.getSettings();
  }

  public loadRoles(): RoleProfile[] {
    const wsRoles = path.join(this.workspaceRoot, "office", "roles.json");
    const appRoles = path.join(this.appRoot, "office", "roles.json");
    const rolesPath = fs.existsSync(wsRoles) ? wsRoles : appRoles;
    if (fs.existsSync(rolesPath)) {
      const raw = JSON.parse(fs.readFileSync(rolesPath, "utf-8")) as { roles?: RoleProfile[] };
      this.roles = Array.isArray(raw.roles) ? raw.roles : [];
    } else {
      this.roles = [];
    }

    const now = new Date().toISOString();
    for (const role of this.roles) {
      const agentId = `agent-${role.roleId}`;
      if (!this.agents.has(agentId)) {
        this.agents.set(agentId, {
          agentId,
          roleId: role.roleId,
          conversationId: null,
          state: "idle",
          currentTaskId: null,
          currentTool: null,
          speechText: null,
          targetRoleId: null,
          posX: role.seat.x,
          posY: role.seat.y,
          updatedAt: now
        });
      }
    }
    return this.roles;
  }

  public getRoles(): RoleProfile[] {
    return this.roles;
  }

  public getRole(roleId: string): RoleProfile | undefined {
    return this.roles.find((r) => r.roleId === roleId);
  }

  private resolveSafeSkillPath(roleId: string): string {
    if (!/^[a-z0-9][a-z0-9_-]{0,28}$/.test(roleId)) {
      throw new Error("INVALID_ROLE_ID");
    }
    const skillsBase = path.resolve(this.workspaceRoot, ".agents", "skills");
    const skillDir = path.resolve(skillsBase, `vo-role-${roleId}`);
    if (!skillDir.startsWith(skillsBase + path.sep)) {
      throw new Error("INVALID_SKILL_PATH");
    }
    return path.join(skillDir, "SKILL.md");
  }

  public getRoleSkillMarkdown(roleId: string): string {
    const role = this.getRole(roleId);
    if (!role) throw new Error(`ROLE_NOT_FOUND:${roleId}`);
    const wsAbs = path.resolve(this.workspaceRoot, role.skillPath);
    if (fs.existsSync(wsAbs)) {
      return fs.readFileSync(wsAbs, "utf-8");
    }
    const appAbs = path.resolve(this.appRoot, role.skillPath);
    if (fs.existsSync(appAbs)) {
      return fs.readFileSync(appAbs, "utf-8");
    }
    return `---\nname: vo-role-${role.roleId}\ndescription: ${role.title}\n---\n# Role: ${role.name}\n- Fokus: ${role.title}\n`;
  }

  public saveRoleProfile(
    roleId: string,
    updates: Partial<
      Pick<RoleProfile, "name" | "title" | "defaultModel" | "defaultEffort" | "executionMode" | "maxTimeoutSec" | "avatarTheme">
    > & {
      skillMarkdown?: string;
    }
  ): RoleProfile {
    const idx = this.roles.findIndex((r) => r.roleId === roleId);
    if (idx === -1) throw new Error(`ROLE_NOT_FOUND:${roleId}`);
    const current = this.roles[idx];
    const updated: RoleProfile = {
      ...current,
      name: updates.name?.trim() || current.name,
      title: updates.title?.trim() || current.title,
      defaultModel:
        typeof updates.defaultModel === "string" && updates.defaultModel.trim()
          ? updates.defaultModel.trim()
          : current.defaultModel,
      defaultEffort: updates.defaultEffort ?? current.defaultEffort,
      executionMode: updates.executionMode ?? current.executionMode,
      maxTimeoutSec:
        typeof updates.maxTimeoutSec === "number" && updates.maxTimeoutSec >= 30
          ? Math.min(900, updates.maxTimeoutSec)
          : current.maxTimeoutSec,
      avatarTheme: updates.avatarTheme ?? current.avatarTheme
    };
    this.roles[idx] = updated;
    this.persistRolesJson();

    if (typeof updates.skillMarkdown === "string") {
      const skillFile = this.resolveSafeSkillPath(roleId);
      fs.mkdirSync(path.dirname(skillFile), { recursive: true });
      fs.writeFileSync(skillFile, updates.skillMarkdown, "utf-8");
    }
    return updated;
  }

  public createRoleProfile(input: {
    roleId: string;
    name: string;
    title: string;
    shirtColor?: string;
    defaultEffort?: RoleProfile["defaultEffort"];
    executionMode?: RoleProfile["executionMode"];
    skillMarkdown?: string;
  }): RoleProfile {
    const roleId = input.roleId.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,24}$/.test(roleId)) {
      throw new Error("INVALID_ROLE_ID");
    }
    if (this.getRole(roleId)) {
      throw new Error(`ROLE_EXISTS:${roleId}`);
    }
    const name = input.name.trim();
    if (!name) throw new Error("INVALID_ROLE_NAME");

    const extraIndex = Math.max(0, this.roles.length - 5);
    const seat = { x: 460 + (extraIndex % 4) * 72, y: 315, facing: "down" as const };
    const skillRel = `.agents/skills/vo-role-${roleId}/SKILL.md`;
    const newRole: RoleProfile = {
      roleId,
      name,
      title: input.title.trim() || name,
      deskZoneId: "zone-eng",
      seat,
      avatarTheme: {
        shirt: input.shirtColor || "#0284C7",
        accent: "#F59E0B",
        accessory: "badge"
      },
      skillPath: skillRel,
      defaultModel: "default",
      defaultEffort: input.defaultEffort ?? "low",
      maxTimeoutSec: 240,
      executionMode: input.executionMode ?? "accept-edits",
      isDefault: false
    };

    const skillFile = this.resolveSafeSkillPath(roleId);
    fs.mkdirSync(path.dirname(skillFile), { recursive: true });
    const md =
      input.skillMarkdown?.trim() ||
      `---\nname: vo-role-${roleId}\ndescription: ${newRole.title} agent role for Virtual Office AI.\n---\n# Role: ${newRole.name}\n- **Fokus**: ${newRole.title}\n- **Format Output**: Ringkas, jelas, dan langsung pada solusi.\n`;
    fs.writeFileSync(skillFile, md + "\n", "utf-8");

    this.roles.push(newRole);
    this.persistRolesJson();

    const agentId = `agent-${roleId}`;
    this.agents.set(agentId, {
      agentId,
      roleId,
      conversationId: null,
      state: "idle",
      currentTaskId: null,
      currentTool: null,
      speechText: null,
      targetRoleId: null,
      recentFiles: [],
      posX: seat.x,
      posY: seat.y,
      updatedAt: new Date().toISOString()
    });

    return newRole;
  }

  public deleteRoleProfile(roleId: string): RoleProfile {
    const idx = this.roles.findIndex((r) => r.roleId === roleId);
    if (idx === -1) throw new Error(`ROLE_NOT_FOUND:${roleId}`);
    const target = this.roles[idx];
    if (target.isDefault) throw new Error("CANNOT_DELETE_DEFAULT_ROLE");

    this.roles.splice(idx, 1);
    const agentId = `agent-${roleId}`;
    this.agents.delete(agentId);
    const timer = this.doneTimers.get(agentId);
    if (timer) {
      clearTimeout(timer);
      this.doneTimers.delete(agentId);
    }

    // Safely remove custom skill directory inside .agents/skills/vo-role-<roleId>
    try {
      const skillFile = this.resolveSafeSkillPath(roleId);
      const skillDir = path.dirname(skillFile);
      if (fs.existsSync(skillDir)) {
        fs.rmSync(skillDir, { recursive: true, force: true });
      }
    } catch {
      // Non-fatal cleanup
    }

    this.persistRolesJson();
    return target;
  }

  private persistRolesJson(): void {
    const rolesPath = path.join(this.workspaceRoot, "office", "roles.json");
    fs.mkdirSync(path.dirname(rolesPath), { recursive: true });
    fs.writeFileSync(rolesPath, JSON.stringify({ roles: this.roles }, null, 2) + "\n", "utf-8");
  }

  public bindConversationToRole(conversationId: string, roleId: string): void {
    this.conversationToRole.set(conversationId, roleId);
  }

  public getSnapshot(): OfficeSnapshot {
    return {
      workspaceName: path.basename(this.workspaceRoot),
      workspaceRoot: this.workspaceRoot,
      roles: this.roles,
      agents: Array.from(this.agents.values()),
      recentEvents: this.recentEvents.slice(-100),
      tasks: Array.from(this.tasks.values()).slice(-50),
      settings: this.getSettings(),
      serverTime: new Date().toISOString()
    };
  }

  public getTasks(): TaskRun[] {
    return Array.from(this.tasks.values());
  }

  public getTask(taskId: string): TaskRun | undefined {
    return this.tasks.get(taskId);
  }

  public findTaskByClientRequestId(clientRequestId: string): TaskRun | undefined {
    for (const task of this.tasks.values()) {
      if (task.clientRequestId === clientRequestId) return task;
    }
    return undefined;
  }

  public findTaskByConversationId(conversationId: string): TaskRun | undefined {
    for (const task of this.tasks.values()) {
      if (task.conversationId === conversationId) return task;
    }
    return undefined;
  }

  public appendTaskLog(
    taskId: string,
    kind: "route" | "info" | "tool" | "stderr" | "error",
    text: string
  ): TaskRun | undefined {
    const task = this.tasks.get(taskId);
    if (!task) return undefined;
    const logs = task.logs ?? [];
    logs.push({ ts: new Date().toISOString(), kind, text: text.slice(0, 500) });
    task.logs = logs.slice(-80);
    this.tasks.set(taskId, task);
    this.taskDb.upsertTask(task);
    return task;
  }

  public clearFinishedTasks(): number {
    let removed = 0;
    for (const [id, t] of this.tasks.entries()) {
      if (t.status === "completed" || t.status === "failed" || t.status === "cancelled") {
        this.tasks.delete(id);
        removed++;
      }
    }
    this.taskDb.deleteFinishedTasks();
    return removed;
  }

  public upsertTask(task: TaskRun): void {
    this.tasks.set(task.taskId, task);
    this.taskDb.upsertTask(task);
  }

  /**
   * Builds a compact Shared Team Memory brief from the latest completed/waiting tasks
   * persisted in local SQLite so any role (or AI Router) in a follow-up chat understands
   * previous findings without losing context across chats or server restarts.
   */
  public getSharedContextBrief(opts?: {
    excludeTaskId?: string;
    maxTasks?: number;
    maxChars?: number;
  }): { text: string; count: number } {
    const maxTasks = opts?.maxTasks ?? 3;
    const maxChars = opts?.maxChars ?? 2200;
    const candidates = Array.from(this.tasks.values())
      .filter((t) => {
        if (opts?.excludeTaskId && t.taskId === opts.excludeTaskId) return false;
        if (t.taskId.startsWith("route_")) return false;
        if (t.status !== "completed" && t.status !== "waiting_input") return false;
        return Boolean((t.outputLog && t.outputLog.trim()) || (t.summary && t.summary.trim()));
      })
      .sort((a, b) => Date.parse(b.finishedAt || b.startedAt) - Date.parse(a.finishedAt || a.startedAt))
      .slice(0, maxTasks)
      .reverse();

    if (candidates.length === 0) return { text: "", count: 0 };

    const perTaskBudget = Math.floor(maxChars / candidates.length);
    const sections = candidates.map((t, idx) => {
      const title = t.groupTitle || t.stepTitle || t.prompt.slice(0, 60);
      const body = (t.outputLog?.trim() || t.summary?.trim() || "").slice(0, perTaskBudget);
      return `${idx + 1}. [${t.roleId.toUpperCase()}] "${title}" (${(t.finishedAt || t.startedAt).slice(0, 16).replace("T", " ")}):\n${body}`;
    });

    const text = `[Shared Context Tim — Ringkasan ${candidates.length} Tugas Terakhir di Workspace Ini]\n${sections.join("\n\n")}`;
    return { text: text.slice(0, maxChars + 200), count: candidates.length };
  }

  public resolveRoleId(payload: AgyHookPayload, explicitRoleId?: string): string {
    const known = this.roles.map((r) => r.roleId);
    if (explicitRoleId && known.includes(explicitRoleId)) {
      return explicitRoleId;
    }
    if (payload.conversationId && this.conversationToRole.has(payload.conversationId)) {
      return this.conversationToRole.get(payload.conversationId)!;
    }
    const inferred = inferRoleIdFromText(payload.lastUserInput, known);
    if (inferred) {
      if (payload.conversationId) this.conversationToRole.set(payload.conversationId, inferred);
      return inferred;
    }
    return known.includes("owner") ? "owner" : (known[0] ?? "guest");
  }

  public ingestAgyHook(
    rawPayload: AgyHookPayload,
    source: OfficeEvent["source"] = "agy_hook",
    opts?: { roleId?: string; taskId?: string | null }
  ): { event: OfficeEvent; agent: AgentRuntimeState; updatedTask?: TaskRun } {
    const safePayload = redactValue(rawPayload) as AgyHookPayload;
    const known = this.roles.map((r) => r.roleId);
    const roleId = this.resolveRoleId(safePayload, opts?.roleId);
    const mapped = mapAgyHookToOffice(safePayload, known);

    const agentId = `agent-${roleId}`;
    const now = new Date().toISOString();
    const existing = this.agents.get(agentId) ?? {
      agentId,
      roleId,
      conversationId: null,
      state: "idle" as const,
      currentTaskId: null,
      currentTool: null,
      speechText: null,
      targetRoleId: null,
      posX: 600,
      posY: 260,
      updatedAt: now
    };

    const touchedPath =
      typeof safePayload.toolCall?.args?.Path === "string"
        ? safePayload.toolCall.args.Path
        : typeof safePayload.toolCall?.args?.TargetFile === "string"
          ? safePayload.toolCall.args.TargetFile
          : null;
    const prevFiles = existing.recentFiles ?? [];
    let recentFiles = prevFiles;
    if (touchedPath && mapped.toolName && /edit|write|replace/i.test(mapped.toolName)) {
      const shortName = touchedPath.split(/[\\/]/).slice(-2).join("/");
      recentFiles = [shortName, ...prevFiles.filter((f) => f !== shortName)].slice(0, 12);
      const activeTaskId = opts?.taskId ?? existing.currentTaskId;
      if (activeTaskId) {
        const t = this.tasks.get(activeTaskId);
        if (t) {
          const tf = t.filesTouched ?? [];
          if (!tf.includes(shortName)) {
            t.filesTouched = [...tf, shortName].slice(-20);
          }
        }
      }
    }

    const updatedAgent: AgentRuntimeState = {
      ...existing,
      conversationId: safePayload.conversationId ?? existing.conversationId,
      state: mapped.mappedState,
      currentTaskId: opts?.taskId !== undefined ? opts.taskId : existing.currentTaskId,
      currentTool: mapped.toolName,
      speechText: mapped.summary,
      targetRoleId: mapped.targetRoleId,
      recentFiles,
      updatedAt: now
    };
    this.agents.set(agentId, updatedAgent);

    const event: OfficeEvent = {
      eventId: `evt_${crypto.randomBytes(6).toString("hex")}`,
      timestamp: now,
      source,
      eventType: mapped.eventType,
      agentId,
      roleId,
      taskId: opts?.taskId ?? existing.currentTaskId,
      conversationId: safePayload.conversationId ?? null,
      stepIdx: typeof safePayload.stepIdx === "number" ? safePayload.stepIdx : null,
      payload: {
        toolName: mapped.toolName,
        summary: mapped.summary,
        mappedState: mapped.mappedState,
        targetRoleId: mapped.targetRoleId,
        error: mapped.error,
        rawHookEvent: safePayload.hookEventName ?? null,
        argsPreview: safePayload.toolCall?.args ? redactValue(safePayload.toolCall.args) : undefined
      }
    };

    this.recordEvent(event);
    this.scheduleDoneCooldown(agentId, mapped.mappedState);

    // Attach hook activity directly into the owning TaskRun's live logs so users see every tool call!
    let updatedTask: TaskRun | undefined;
    const linkedTaskId =
      opts?.taskId ??
      (safePayload.conversationId ? this.findTaskByConversationId(safePayload.conversationId)?.taskId : undefined) ??
      existing.currentTaskId;
    if (linkedTaskId && source === "agy_hook") {
      const hookKind = mapped.error ? "error" : mapped.toolName ? "tool" : "info";
      const detail = mapped.toolName
        ? `[${mapped.toolName}] ${mapped.summary}${mapped.error ? ` — ${mapped.error}` : ""}`
        : mapped.summary;
      updatedTask = this.appendTaskLog(linkedTaskId, hookKind, detail);
    }

    return { event, agent: updatedAgent, updatedTask };
  }

  public recordCustomEvent(
    roleId: string,
    eventType: string,
    mappedState: AgentRuntimeState["state"],
    summary: string,
    opts?: {
      source?: OfficeEvent["source"];
      taskId?: string | null;
      conversationId?: string | null;
      error?: string | null;
    }
  ): { event: OfficeEvent; agent: AgentRuntimeState } {
    const agentId = `agent-${roleId}`;
    const now = new Date().toISOString();
    const existing = this.agents.get(agentId) ?? {
      agentId,
      roleId,
      conversationId: null,
      state: "idle" as const,
      currentTaskId: null,
      currentTool: null,
      speechText: null,
      targetRoleId: null,
      posX: 600,
      posY: 260,
      updatedAt: now
    };

    const updatedAgent: AgentRuntimeState = {
      ...existing,
      conversationId: opts?.conversationId ?? existing.conversationId,
      state: mappedState,
      currentTaskId: opts?.taskId !== undefined ? opts.taskId : existing.currentTaskId,
      speechText: summary,
      updatedAt: now
    };
    this.agents.set(agentId, updatedAgent);

    const event: OfficeEvent = {
      eventId: `evt_${crypto.randomBytes(6).toString("hex")}`,
      timestamp: now,
      source: opts?.source ?? "orchestrator",
      eventType,
      agentId,
      roleId,
      taskId: opts?.taskId ?? existing.currentTaskId,
      conversationId: opts?.conversationId ?? existing.conversationId,
      stepIdx: null,
      payload: {
        summary,
        mappedState,
        error: opts?.error ?? null
      }
    };

    this.recordEvent(event);
    this.scheduleDoneCooldown(agentId, mappedState);
    return { event, agent: updatedAgent };
  }

  private scheduleDoneCooldown(agentId: string, state: AgentRuntimeState["state"]): void {
    const prev = this.doneTimers.get(agentId);
    if (prev) {
      clearTimeout(prev);
      this.doneTimers.delete(agentId);
    }
    const delayMs = state === "done" ? 5000 : state === "talking" ? 4500 : state === "error" ? 8000 : 0;
    if (delayMs > 0) {
      const timer = setTimeout(() => {
        const current = this.agents.get(agentId);
        if (current && current.state === state) {
          const idleAgent: AgentRuntimeState = {
            ...current,
            state: "idle",
            currentTaskId: null,
            currentTool: null,
            speechText: null,
            targetRoleId: null,
            updatedAt: new Date().toISOString()
          };
          this.agents.set(agentId, idleAgent);
          this.onAgentCooldown?.(idleAgent);
        }
        this.doneTimers.delete(agentId);
      }, delayMs);
      timer.unref();
      this.doneTimers.set(agentId, timer);
    }
  }

  private recordEvent(event: OfficeEvent): void {
    this.recentEvents.push(event);
    if (this.recentEvents.length > MAX_RECENT_EVENTS) {
      this.recentEvents.splice(0, this.recentEvents.length - MAX_RECENT_EVENTS);
    }
    const day = event.timestamp.slice(0, 10);
    const file = path.join(this.dataDir, `events-${day}.ndjson`);
    try {
      fs.appendFileSync(file, `${JSON.stringify(event)}\n`, "utf-8");
    } catch {
      // Non-fatal local logging failure
    }
  }

  public listReplayDays(): Array<{ date: string; count: number }> {
    if (!fs.existsSync(this.dataDir)) return [];
    const files = fs
      .readdirSync(this.dataDir)
      .filter((f) => /^events-\d{4}-\d{2}-\d{2}\.ndjson$/.test(f))
      .sort()
      .reverse();
    return files.map((fname) => {
      const date = fname.slice(7, 17);
      const raw = fs.readFileSync(path.join(this.dataDir, fname), "utf-8").trim();
      const count = raw ? raw.split("\n").length : 0;
      return { date, count };
    });
  }

  public getReplayEvents(dateStr: string, limit = 300): OfficeEvent[] {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new Error("INVALID_DATE");
    }
    const file = path.join(this.dataDir, `events-${dateStr}.ndjson`);
    if (!fs.existsSync(file)) return [];
    const lines = fs
      .readFileSync(file, "utf-8")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const events: OfficeEvent[] = [];
    for (const line of lines.slice(-limit)) {
      try {
        events.push(JSON.parse(line) as OfficeEvent);
      } catch {
        // Skip malformed NDJSON line
      }
    }
    return events;
  }

  public dispose(): void {
    for (const timer of this.doneTimers.values()) {
      clearTimeout(timer);
    }
    this.doneTimers.clear();
    this.taskDb.close();
  }
}
