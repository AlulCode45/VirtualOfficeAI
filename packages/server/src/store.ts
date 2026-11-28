import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  type AgentRuntimeState,
  type AgyHookPayload,
  type OfficeEvent,
  type OfficeSnapshot,
  type RoleProfile,
  type TaskRun,
  inferRoleIdFromText,
  mapAgyHookToOffice,
  redactValue
} from "@vo/shared";

const MAX_RECENT_EVENTS = 200;

export class OfficeStore {
  private readonly workspaceRoot: string;
  private readonly dataDir: string;
  private roles: RoleProfile[] = [];
  private agents = new Map<string, AgentRuntimeState>();
  private recentEvents: OfficeEvent[] = [];
  private tasks = new Map<string, TaskRun>();
  private conversationToRole = new Map<string, string>();
  private doneTimers = new Map<string, NodeJS.Timeout>();

  constructor(workspaceRoot: string, dataDir?: string) {
    this.workspaceRoot = workspaceRoot;
    this.dataDir = dataDir ?? path.join(workspaceRoot, ".vo-data");
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.loadRoles();
  }

  public loadRoles(): RoleProfile[] {
    const rolesPath = path.join(this.workspaceRoot, "office", "roles.json");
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

  public bindConversationToRole(conversationId: string, roleId: string): void {
    this.conversationToRole.set(conversationId, roleId);
  }

  public getSnapshot(): OfficeSnapshot {
    return {
      roles: this.roles,
      agents: Array.from(this.agents.values()),
      recentEvents: this.recentEvents.slice(-100),
      tasks: Array.from(this.tasks.values()).slice(-50),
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

  public upsertTask(task: TaskRun): void {
    this.tasks.set(task.taskId, task);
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
  ): { event: OfficeEvent; agent: AgentRuntimeState } {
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

    const updatedAgent: AgentRuntimeState = {
      ...existing,
      conversationId: safePayload.conversationId ?? existing.conversationId,
      state: mapped.mappedState,
      currentTaskId: opts?.taskId !== undefined ? opts.taskId : existing.currentTaskId,
      currentTool: mapped.toolName,
      speechText: mapped.summary,
      targetRoleId: mapped.targetRoleId,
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
    return { event, agent: updatedAgent };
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
    if (state === "done") {
      const timer = setTimeout(() => {
        const current = this.agents.get(agentId);
        if (current && current.state === "done") {
          this.agents.set(agentId, {
            ...current,
            state: "idle",
            currentTool: null,
            speechText: null,
            updatedAt: new Date().toISOString()
          });
        }
        this.doneTimers.delete(agentId);
      }, 5000);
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

  public dispose(): void {
    for (const timer of this.doneTimers.values()) {
      clearTimeout(timer);
    }
    this.doneTimers.clear();
  }
}
