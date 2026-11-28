import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, WebSocket } from "ws";
import {
  analyzeAndRoutePrompt,
  normalizeCliHookPayload,
  type AgyHookPayload,
  type EffortLevel,
  type MissionStep,
  type RoleProfile
} from "@vo/shared";
import { OfficeStore } from "./store.js";
import { TaskOrchestrator, type DispatchTaskInput } from "./orchestrator.js";

const MAX_BODY_BYTES = 512 * 1024; // 512 KB
const __serverDir = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_APP_ROOT = path.resolve(__serverDir, "..", "..", "..");

export interface BridgeServerOptions {
  workspaceRoot: string;
  host?: string;
  port?: number;
  dataDir?: string;
}

export function isAllowedLocalOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // Non-browser local tools (curl, Node ws client)
  try {
    const u = new URL(origin);
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      (u.hostname === "localhost" || u.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("PAYLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf-8")));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data)
  });
  res.end(data);
}

export function createBridgeServer(options: BridgeServerOptions) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 4173;
  const store = new OfficeStore(options.workspaceRoot, options.dataDir);
  const clients = new Set<WebSocket>();

  const broadcast = (msg: unknown) => {
    const encoded = JSON.stringify(msg);
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(encoded);
      }
    }
  };

  store.setOnAgentCooldown(() => {
    broadcast({ type: "snapshot", data: store.getSnapshot() });
  });

  const orchestrator = new TaskOrchestrator(options.workspaceRoot, store, broadcast);

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && isAllowedLocalOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlObj = new URL(req.url ?? "/", `http://${host}:${port}`);
    const pathname = urlObj.pathname;

    try {
      if (req.method === "GET" && pathname === "/api/v1/health") {
        return sendJson(res, 200, { status: "ok", bind: host, rolesCount: store.getRoles().length });
      }

      if (req.method === "GET" && pathname === "/api/v1/office/state") {
        return sendJson(res, 200, store.getSnapshot());
      }

      if (req.method === "GET" && pathname === "/api/v1/office/map") {
        const mapPath = path.join(options.workspaceRoot, "office", "map.json");
        if (!fs.existsSync(mapPath)) {
          return sendJson(res, 404, { error: "Office map not found" });
        }
        return sendJson(res, 200, JSON.parse(fs.readFileSync(mapPath, "utf-8")));
      }

      if (req.method === "POST" && pathname === "/api/v1/simulate") {
        // 0-token live simulation sequence to preview all 5 roles animating in realtime
        const steps: Array<{ delay: number; payload: AgyHookPayload }> = [
          {
            delay: 0,
            payload: {
              hookEventName: "PreInvocation",
              conversationId: "sim-owner",
              lastUserInput: "[role:owner] Review prioritas sprint MVP"
            }
          },
          {
            delay: 900,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-owner",
              lastUserInput: "[role:owner]",
              toolCall: { name: "send_message", args: { Role: "Project Manager", Message: "Siapkan breakdown tugas" } }
            }
          },
          {
            delay: 2600,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-pm",
              lastUserInput: "[role:pm] Pecah task ke FE & BE",
              toolCall: { name: "invoke_subagent", args: { Role: "Frontend", TypeName: "frontend" } }
            }
          },
          {
            delay: 4200,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-pm",
              lastUserInput: "[role:pm]",
              toolCall: { name: "invoke_subagent", args: { Role: "Backend", TypeName: "backend" } }
            }
          },
          {
            delay: 4800,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-fe",
              lastUserInput: "[role:frontend]",
              toolCall: { name: "read_file", args: { Path: "packages/web/src/canvas/OfficeCanvas.tsx" } }
            }
          },
          {
            delay: 5800,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-fe",
              lastUserInput: "[role:frontend]",
              toolCall: { name: "edit_file", args: { Path: "packages/web/src/canvas/OfficeCanvas.tsx" } }
            }
          },
          {
            delay: 5400,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-be",
              lastUserInput: "[role:backend]",
              toolCall: { name: "edit_file", args: { Path: "packages/server/src/server.ts" } }
            }
          },
          {
            delay: 7600,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-be",
              lastUserInput: "[role:backend]",
              toolCall: { name: "send_message", args: { Role: "QA", Message: "API siap dites" } }
            }
          },
          {
            delay: 8800,
            payload: {
              hookEventName: "PreToolUse",
              conversationId: "sim-qa",
              lastUserInput: "[role:qa]",
              toolCall: { name: "run_command", args: { CommandLine: "npm run test:m1" } }
            }
          },
          {
            delay: 10800,
            payload: { hookEventName: "Stop", conversationId: "sim-owner", lastUserInput: "[role:owner]", fullyIdle: true }
          },
          {
            delay: 11100,
            payload: { hookEventName: "Stop", conversationId: "sim-pm", lastUserInput: "[role:pm]", fullyIdle: true }
          },
          {
            delay: 11400,
            payload: { hookEventName: "Stop", conversationId: "sim-fe", lastUserInput: "[role:frontend]", fullyIdle: true }
          },
          {
            delay: 11700,
            payload: { hookEventName: "Stop", conversationId: "sim-be", lastUserInput: "[role:backend]", fullyIdle: true }
          },
          {
            delay: 12100,
            payload: { hookEventName: "Stop", conversationId: "sim-qa", lastUserInput: "[role:qa]", fullyIdle: true }
          }
        ];

        for (const step of steps) {
          const t = setTimeout(() => {
            const { event, agent } = store.ingestAgyHook(step.payload, "system");
            broadcast({ type: "event", data: event, agent });
          }, step.delay);
          t.unref();
        }
        return sendJson(res, 202, { started: true, steps: steps.length, tokenCost: 0 });
      }

      if (req.method === "GET" && pathname === "/api/v1/roles") {
        return sendJson(res, 200, { roles: store.getRoles() });
      }

      const roleSkillMatch = pathname.match(/^\/api\/v1\/roles\/([^/]+)\/skill$/);
      if (req.method === "GET" && roleSkillMatch) {
        const roleId = decodeURIComponent(roleSkillMatch[1]);
        const role = store.getRole(roleId);
        if (!role) return sendJson(res, 404, { error: `ROLE_NOT_FOUND:${roleId}` });
        const skillMarkdown = store.getRoleSkillMarkdown(roleId);
        return sendJson(res, 200, { role, skillMarkdown });
      }

      if (req.method === "POST" && pathname === "/api/v1/roles") {
        const body = (await readJsonBody(req)) as {
          roleId: string;
          name: string;
          title: string;
          shirtColor?: string;
          defaultEffort?: RoleProfile["defaultEffort"];
          executionMode?: RoleProfile["executionMode"];
          skillMarkdown?: string;
        };
        const created = store.createRoleProfile(body);
        broadcast({ type: "roles_updated", data: store.getRoles() });
        broadcast({ type: "snapshot", data: store.getSnapshot() });
        return sendJson(res, 201, { role: created });
      }

      const roleUpdateMatch = pathname.match(/^\/api\/v1\/roles\/([^/]+)$/);
      if (req.method === "PUT" && roleUpdateMatch) {
        const roleId = decodeURIComponent(roleUpdateMatch[1]);
        const body = (await readJsonBody(req)) as Partial<RoleProfile> & { skillMarkdown?: string };
        const updated = store.saveRoleProfile(roleId, body);
        broadcast({ type: "roles_updated", data: store.getRoles() });
        return sendJson(res, 200, { role: updated });
      }

      if (req.method === "DELETE" && roleUpdateMatch) {
        const roleId = decodeURIComponent(roleUpdateMatch[1]);
        const deleted = store.deleteRoleProfile(roleId);
        broadcast({ type: "roles_updated", data: store.getRoles() });
        broadcast({ type: "snapshot", data: store.getSnapshot() });
        return sendJson(res, 200, { deleted });
      }

      if (req.method === "POST" && pathname === "/api/v1/missions/plan") {
        // 0-token instant mission draft template ready for human review/edit before executing
        const body = (await readJsonBody(req)) as { goal?: string };
        const goal = (body.goal ?? "").trim();
        if (!goal) return sendJson(res, 422, { error: "Goal misi tidak boleh kosong" });
        const steps: MissionStep[] = [
          {
            roleId: "pm",
            title: "Pecah Requirement & Kriteria Selesai",
            prompt: `Analisis tujuan berikut dan susun checklist implementasi singkat (maks 5 poin) untuk tim Frontend, Backend, dan QA:\n${goal}`,
            effort: "low"
          },
          {
            roleId: "backend",
            title: "Implementasi API & Logic Backend",
            prompt: `Implementasikan kebutuhan backend/API untuk tujuan berikut secara rapi dan aman:\n${goal}`,
            effort: "medium"
          },
          {
            roleId: "frontend",
            title: "Implementasi UI & Integrasi Frontend",
            prompt: `Implementasikan kebutuhan antarmuka UI untuk tujuan berikut secara responsif dan mudah dipakai:\n${goal}`,
            effort: "medium"
          },
          {
            roleId: "qa",
            title: "Verifikasi Test & Edge Cases",
            prompt: `Jalankan build, typecheck, dan automated tests terkait tujuan berikut lalu laporkan status PASS/FAIL:\n${goal}`,
            effort: "low"
          }
        ];
        return sendJson(res, 200, { goal, steps, tokenCost: 0 });
      }

      if (req.method === "GET" && pathname === "/api/v1/settings") {
        return sendJson(res, 200, { settings: store.getSettings() });
      }

      if (req.method === "PUT" && pathname === "/api/v1/settings") {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const saved = store.saveSettings(body);
        broadcast({ type: "settings_updated", data: saved });
        return sendJson(res, 200, { settings: saved });
      }

      if (req.method === "GET" && pathname === "/api/v1/models") {
        const forceRefresh = new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("refresh") === "1";
        const models = await orchestrator.listAvailableModels(forceRefresh);
        return sendJson(res, 200, { models });
      }

      if (req.method === "POST" && pathname === "/api/v1/dispatch/smart") {
        const body = (await readJsonBody(req)) as {
          prompt?: string;
          effort?: EffortLevel;
          useAiRouter?: boolean;
        };
        const prompt = (body.prompt ?? "").trim();
        if (!prompt) return sendJson(res, 422, { error: "Prompt tidak boleh kosong" });

        const settings = store.getSettings();
        const useAi = body.useAiRouter !== undefined ? body.useAiRouter : settings.useAiRouter;
        const effectiveEffort = body.effort ?? settings.defaultEffort ?? "low";

        if (useAi) {
          const { routingTask, detectedPaths } = orchestrator.dispatchSmartWithAI(prompt, effectiveEffort);
          return sendJson(res, 202, {
            mode: "ai_routing",
            routingTaskId: routingTask.taskId,
            routingReason: routingTask.routingReason,
            detectedPaths
          });
        }

        const decision = analyzeAndRoutePrompt(prompt, store.getRoles(), effectiveEffort);
        const dispatched = orchestrator.executeMissionSequential(decision.steps);
        return sendJson(res, 201, {
          mode: "rule_based",
          intent: decision.intent,
          routingReason: decision.routingReason,
          detectedPaths: decision.detectedPaths,
          steps: decision.steps,
          dispatched
        });
      }

      if (req.method === "POST" && pathname === "/api/v1/missions/execute") {
        const body = (await readJsonBody(req)) as { steps?: MissionStep[] };
        const steps = Array.isArray(body.steps) ? body.steps : [];
        if (steps.length === 0) {
          return sendJson(res, 422, { error: "Minimal 1 langkah misi harus dipilih" });
        }
        const dispatched = orchestrator.executeMissionSequential(steps);
        return sendJson(res, 201, { dispatched, mode: "sequential", totalSteps: steps.length });
      }

      if (req.method === "GET" && pathname === "/api/v1/tasks") {
        return sendJson(res, 200, { tasks: store.getTasks().slice().reverse() });
      }

      if (req.method === "POST" && pathname === "/api/v1/tasks/clear") {
        const removed = store.clearFinishedTasks();
        broadcast({ type: "snapshot", data: store.getSnapshot() });
        return sendJson(res, 200, { removed });
      }

      if (req.method === "GET" && pathname === "/api/v1/audio/tracks") {
        const wsAudio = path.resolve(options.workspaceRoot, "assets", "audio");
        const appAudio = path.resolve(DEFAULT_APP_ROOT, "assets", "audio");
        const audioDir = fs.existsSync(wsAudio) ? wsAudio : appAudio;
        if (!fs.existsSync(audioDir)) {
          return sendJson(res, 200, { tracks: [] });
        }
        const allowed = new Set([".mp3", ".ogg", ".wav", ".m4a"]);
        const tracks = fs
          .readdirSync(audioDir)
          .filter((f) => allowed.has(path.extname(f).toLowerCase()))
          .sort()
          .map((name) => ({ name, url: `/assets/audio/${encodeURIComponent(name)}` }));
        return sendJson(res, 200, { tracks });
      }

      if (req.method === "GET" && pathname.startsWith("/assets/audio/")) {
        const rel = decodeURIComponent(pathname.replace("/assets/audio/", ""));
        const wsAudio = path.resolve(options.workspaceRoot, "assets", "audio");
        const appAudio = path.resolve(DEFAULT_APP_ROOT, "assets", "audio");
        const audioBase = fs.existsSync(wsAudio) ? wsAudio : appAudio;
        const target = path.resolve(audioBase, rel);
        if (!target.startsWith(audioBase + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
          return sendJson(res, 404, { error: "Audio file not found" });
        }
        const ext = path.extname(target).toLowerCase();
        const mime =
          ext === ".mp3"
            ? "audio/mpeg"
            : ext === ".ogg"
              ? "audio/ogg"
              : ext === ".wav"
                ? "audio/wav"
                : "audio/mp4";
        res.writeHead(200, { "Content-Type": mime });
        fs.createReadStream(target).pipe(res);
        return;
      }

      const hookMatch = pathname.match(/^\/api\/v1\/hooks\/([a-z0-9_-]+)$/);
      if (req.method === "POST" && hookMatch) {
        const cli = hookMatch[1];
        const rawBody = (await readJsonBody(req)) as Record<string, unknown>;
        const normalized = normalizeCliHookPayload(cli, rawBody);
        const { event, agent, updatedTask } = store.ingestAgyHook(normalized, "agy_hook");
        broadcast({ type: "event", data: event, agent });
        if (updatedTask) {
          broadcast({ type: "task_updated", data: updatedTask });
        }
        return sendJson(res, 202, {
          accepted: true,
          cli,
          eventId: event.eventId,
          mappedState: agent.state
        });
      }

      if (req.method === "GET" && pathname === "/api/v1/replay/days") {
        return sendJson(res, 200, { days: store.listReplayDays() });
      }

      if (req.method === "GET" && pathname === "/api/v1/replay/events") {
        const dateParam = urlObj.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
        const events = store.getReplayEvents(dateParam);
        return sendJson(res, 200, { date: dateParam, events });
      }

      if (req.method === "POST" && pathname === "/api/v1/replay/play") {
        const body = (await readJsonBody(req)) as { date?: string; speed?: number };
        const dateStr = body.date ?? new Date().toISOString().slice(0, 10);
        const speed = Math.max(0.5, Math.min(8, Number(body.speed ?? 2)));
        const events = store.getReplayEvents(dateStr, 60);
        const stepMs = Math.round(700 / speed);
        events.forEach((ev, idx) => {
          const t = setTimeout(() => {
            const replayed = store.recordCustomEvent(
              ev.roleId,
              `replay.${ev.eventType}`,
              ev.payload.mappedState,
              `[Replay] ${ev.payload.summary}`,
              { source: "system", conversationId: ev.conversationId }
            );
            broadcast({ type: "event", data: replayed.event, agent: replayed.agent });
          }, idx * stepMs);
          t.unref();
        });
        return sendJson(res, 202, { playing: true, count: events.length, speed, tokenCost: 0 });
      }

      if (req.method === "POST" && pathname === "/api/v1/tasks") {
        const body = (await readJsonBody(req)) as DispatchTaskInput;
        const { task, deduplicated } = orchestrator.dispatchTask(body);
        return sendJson(res, deduplicated ? 200 : 201, { task, deduplicated });
      }

      const replyMatch = pathname.match(/^\/api\/v1\/tasks\/([^/]+)\/reply$/);
      if (req.method === "POST" && replyMatch) {
        const taskId = decodeURIComponent(replyMatch[1]);
        const body = (await readJsonBody(req)) as { reply?: string };
        const result = orchestrator.replyToTask(taskId, body.reply ?? "");
        return sendJson(res, 201, result);
      }

      const cancelMatch = pathname.match(/^\/api\/v1\/tasks\/([^/]+)\/cancel$/);
      if (req.method === "POST" && cancelMatch) {
        const task = orchestrator.cancelTask(decodeURIComponent(cancelMatch[1]));
        if (!task) return sendJson(res, 404, { error: "Task not found" });
        return sendJson(res, 200, { task });
      }

      // Optional local-only static serving of ModernOffice2DProps_v1.0
      if (req.method === "GET" && pathname.startsWith("/assets/office-props/")) {
        const rel = pathname.replace("/assets/office-props/", "");
        const wsProps = path.resolve(options.workspaceRoot, "assets", "ModernOffice2DProps_v1.0");
        const appProps = path.resolve(DEFAULT_APP_ROOT, "assets", "ModernOffice2DProps_v1.0");
        const propsBase = fs.existsSync(wsProps) ? wsProps : appProps;
        const target = path.resolve(propsBase, rel);
        if (!target.startsWith(propsBase + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
          return sendJson(res, 404, { error: "Asset not found" });
        }
        const ext = path.extname(target).toLowerCase();
        const contentType =
          ext === ".png" ? "image/png" : ext === ".json" ? "application/json" : "application/octet-stream";
        res.writeHead(200, { "Content-Type": contentType });
        fs.createReadStream(target).pipe(res);
        return;
      }

      return sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "INTERNAL_ERROR";
      if (msg === "PAYLOAD_TOO_LARGE") return sendJson(res, 413, { error: msg });
      if (msg === "INVALID_JSON") return sendJson(res, 400, { error: msg });
      if (
        msg === "EMPTY_PROMPT" ||
        msg === "EMPTY_REPLY" ||
        msg === "INVALID_ROLE_ID" ||
        msg === "INVALID_ROLE_NAME" ||
        msg === "INVALID_SKILL_PATH" ||
        msg === "INVALID_DATE"
      ) {
        return sendJson(res, 422, { error: msg });
      }
      if (msg === "CANNOT_DELETE_DEFAULT_ROLE") return sendJson(res, 400, { error: msg });
      if (msg.startsWith("ROLE_EXISTS:")) return sendJson(res, 409, { error: msg });
      if (msg.startsWith("ROLE_NOT_FOUND:") || msg.startsWith("TASK_NOT_FOUND:")) {
        return sendJson(res, 404, { error: msg });
      }
      return sendJson(res, 500, { error: msg });
    }
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const urlObj = new URL(req.url ?? "/", `http://${host}:${port}`);
    if (urlObj.pathname !== "/ws/office") {
      socket.destroy();
      return;
    }
    if (!isAllowedLocalOrigin(req.headers.origin)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.on("error", () => clients.delete(ws));
    ws.send(JSON.stringify({ type: "snapshot", data: store.getSnapshot() }));
    ws.on("close", () => clients.delete(ws));
  });

  const close = () =>
    new Promise<void>((resolve) => {
      orchestrator.shutdownAll();
      store.dispose();
      for (const ws of clients) ws.close();
      wss.close(() => {
        server.close(() => resolve());
      });
    });

  return { server, wss, store, orchestrator, close };
}
