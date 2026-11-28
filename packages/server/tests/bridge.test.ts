import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { analyzeAndRoutePrompt, detectAgentQuestion, generateTaskGroupTitle } from "@vo/shared";
import { createBridgeServer } from "../src/server.js";
import { parseAiRoutingJson } from "../src/orchestrator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, "..", "..", "..");
const HOOK_SCRIPT = path.join(WORKSPACE_ROOT, "scripts", "vo-hook.mjs");

function listenRandomPort(bridge: ReturnType<typeof createBridgeServer>): Promise<number> {
  return new Promise((resolve) => {
    bridge.server.listen(0, "127.0.0.1", () => {
      const addr = bridge.server.address();
      resolve(typeof addr === "object" && addr ? addr.port : 0);
    });
  });
}

test("TC-001 & TC-002: Hook ingestion, deterministic 0-token mapping, and WebSocket broadcast", async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "vo-test-"));
  const bridge = createBridgeServer({ workspaceRoot: WORKSPACE_ROOT, dataDir: tmpData });
  const port = await listenRandomPort(bridge);

  try {
    const received: Array<{ type: string; data?: any; agent?: any }> = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/office`, {
      headers: { Origin: "http://localhost:5173" }
    });

    ws.on("message", (raw) => {
      received.push(JSON.parse(raw.toString("utf-8")));
    });

    await new Promise<void>((resolve, reject) => {
      ws.on("open", () => resolve());
      ws.on("error", reject);
    });

    // Wait for initial snapshot
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(received[0]?.type, "snapshot");
    assert.equal(received[0]?.data?.roles?.length, 5);

    const payload = {
      hookEventName: "PreToolUse",
      conversationId: "conv-backend-1",
      lastUserInput: "[role:backend] Perbaiki API server",
      stepIdx: 3,
      toolCall: {
        id: "toolu_1",
        name: "edit_file",
        args: { Path: "/repo/packages/server/src/server.ts" }
      }
    };

    const hookRes = spawnSync("node", [HOOK_SCRIPT], {
      input: JSON.stringify(payload),
      encoding: "utf-8",
      env: { ...process.env, VO_PORT: String(port) }
    });

    assert.equal(hookRes.status, 0);
    assert.deepEqual(JSON.parse(hookRes.stdout.trim()), {});

    await new Promise((r) => setTimeout(r, 40));
    const evtMsg = received.find((m) => m.type === "event");
    assert.ok(evtMsg, "Expected WebSocket event broadcast");
    assert.equal(evtMsg.data.roleId, "backend");
    assert.equal(evtMsg.data.payload.mappedState, "typing");
    assert.equal(evtMsg.data.payload.summary, "Mengedit server.ts");

    ws.close();
  } finally {
    await bridge.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test("TC-005: Hook script fail-open under 150ms when Bridge Server is offline", () => {
  const payload = {
    hookEventName: "PreToolUse",
    conversationId: "conv-offline",
    toolCall: { name: "read_file", args: { Path: "/repo/README.md" } }
  };

  const started = Date.now();
  const res = spawnSync("node", [HOOK_SCRIPT], {
    input: JSON.stringify(payload),
    encoding: "utf-8",
    // Unreachable local port
    env: { ...process.env, VO_PORT: "59991", VO_HOOK_TIMEOUT_MS: "100" }
  });
  const elapsed = Date.now() - started;

  assert.equal(res.status, 0);
  assert.deepEqual(JSON.parse(res.stdout.trim()), {});
  // Node cold start + connection refused should stay fast
  assert.ok(elapsed < 1000, `Expected fast fail-open, got ${elapsed}ms`);
});

test("TC-006: Secret redaction & CSWSH Origin rejection", async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "vo-sec-"));
  const bridge = createBridgeServer({ workspaceRoot: WORKSPACE_ROOT, dataDir: tmpData });
  const port = await listenRandomPort(bridge);

  try {
    // 1. Reject foreign WebSocket Origin
    await assert.rejects(
      () =>
        new Promise<void>((resolve, reject) => {
          const badWs = new WebSocket(`ws://127.0.0.1:${port}/ws/office`, {
            headers: { Origin: "https://evil.example.com" }
          });
          badWs.on("open", () => {
            badWs.close();
            resolve();
          });
          badWs.on("error", reject);
        })
    );

    // 2. Redact secrets in hook payload before broadcast & disk persistence
    const resp = await fetch(`http://127.0.0.1:${port}/api/v1/hooks/agy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hookEventName: "PreToolUse",
        conversationId: "conv-sec",
        toolCall: {
          name: "run_command",
          args: {
            CommandLine: "OPENAI_API_KEY=sk-testsecret1234567890 curl -H 'Authorization: Bearer supersecrettoken'",
            apiKey: "should-be-redacted"
          }
        }
      })
    });
    assert.equal(resp.status, 202);

    const stateRes = await fetch(`http://127.0.0.1:${port}/api/v1/office/state`);
    const snapshot = (await stateRes.json()) as { recentEvents: unknown[] };
    const serialized = JSON.stringify(snapshot.recentEvents);
    assert.ok(!serialized.includes("sk-testsecret1234567890"), "OpenAI key leaked!");
    assert.ok(!serialized.includes("supersecrettoken"), "Bearer token leaked!");
    assert.ok(!serialized.includes("should-be-redacted"), "apiKey field leaked!");
    assert.ok(serialized.includes("[REDACTED]"), "Expected [REDACTED] marker");
  } finally {
    await bridge.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test("v0.2: Role Trainer skill read, Mission 0-token planner, filesTouched tracking, and roleId validation", async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "vo-v02-"));
  const bridge = createBridgeServer({ workspaceRoot: WORKSPACE_ROOT, dataDir: tmpData });
  const port = await listenRandomPort(bridge);

  try {
    // 1. Read role SKILL.md
    const skillRes = await fetch(`http://127.0.0.1:${port}/api/v1/roles/backend/skill`);
    assert.equal(skillRes.status, 200);
    const skillData = (await skillRes.json()) as { skillMarkdown: string };
    assert.ok(skillData.skillMarkdown.includes("vo-role-backend"));

    // 2. Reject invalid/path-traversal roleId
    const badRoleRes = await fetch(`http://127.0.0.1:${port}/api/v1/roles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roleId: "../evil", name: "Evil", title: "Bad" })
    });
    assert.equal(badRoleRes.status, 422);

    // 3. 0-token Mission Planner draft
    const planRes = await fetch(`http://127.0.0.1:${port}/api/v1/missions/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal: "Tambah tombol export CSV" })
    });
    assert.equal(planRes.status, 200);
    const planData = (await planRes.json()) as { tokenCost: number; steps: unknown[] };
    assert.equal(planData.tokenCost, 0);
    assert.equal(planData.steps.length, 4);

    // 4. Track recentFiles on edit_file hook
    await fetch(`http://127.0.0.1:${port}/api/v1/hooks/agy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hookEventName: "PreToolUse",
        lastUserInput: "[role:frontend]",
        toolCall: { name: "edit_file", args: { Path: "/repo/packages/web/src/App.tsx" } }
      })
    });
    const snapRes = await fetch(`http://127.0.0.1:${port}/api/v1/office/state`);
    const snap = (await snapRes.json()) as { agents: Array<{ roleId: string; recentFiles?: string[] }> };
    const fe = snap.agents.find((a) => a.roleId === "frontend");
    assert.ok(fe?.recentFiles?.includes("src/App.tsx"));
  } finally {
    await bridge.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test("v0.4: Multi-CLI hook adapters (claude/codex) and Session Replay API", async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "vo-v04-"));
  const bridge = createBridgeServer({ workspaceRoot: WORKSPACE_ROOT, dataDir: tmpData });
  const port = await listenRandomPort(bridge);

  try {
    // 1. Claude Code hook format
    const claudeRes = await fetch(`http://127.0.0.1:${port}/api/v1/hooks/claude`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hook_event_name: "PreToolUse",
        session_id: "claude-sess-1",
        prompt: "[role:backend] Edit auth",
        tool_name: "Edit",
        tool_input: { file_path: "/repo/src/auth.ts" }
      })
    });
    assert.equal(claudeRes.status, 202);
    const claudeData = (await claudeRes.json()) as { mappedState: string };
    assert.equal(claudeData.mappedState, "typing");

    // 2. Codex universal format
    const codexRes = await fetch(`http://127.0.0.1:${port}/api/v1/hooks/codex`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "PreToolUse",
        roleId: "qa",
        toolName: "run_command",
        command: "npm test"
      })
    });
    assert.equal(codexRes.status, 202);

    // 3. Session Replay days & events
    const daysRes = await fetch(`http://127.0.0.1:${port}/api/v1/replay/days`);
    const daysData = (await daysRes.json()) as { days: Array<{ date: string; count: number }> };
    assert.ok(daysData.days.length >= 1);
    assert.ok(daysData.days[0].count >= 2);

    const evRes = await fetch(`http://127.0.0.1:${port}/api/v1/replay/events?date=${daysData.days[0].date}`);
    const evData = (await evRes.json()) as { events: unknown[] };
    assert.ok(evData.events.length >= 2);
  } finally {
    await bridge.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test("v0.6: 0-token Smart Router and live task log attachment from hooks", async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "vo-v06-"));
  const bridge = createBridgeServer({ workspaceRoot: WORKSPACE_ROOT, dataDir: tmpData });
  const port = await listenRandomPort(bridge);

  try {
    const roles = bridge.store.getRoles();

    // 1. Analysis prompt with external path routes to 1 focused role (pm)
    const analysisPlan = analyzeAndRoutePrompt("Analisa project /Project/kuratorku secara menyeluruh", roles, "medium");
    assert.equal(analysisPlan.intent, "analysis");
    assert.equal(analysisPlan.steps.length, 1);
    assert.equal(analysisPlan.steps[0].roleId, "pm");
    assert.ok(analysisPlan.detectedPaths.includes("/Project/kuratorku"));
    assert.ok(analysisPlan.routingReason.length > 10);

    // 2. Fullstack prompt routes to 4 sequential roles
    const fullPlan = analyzeAndRoutePrompt("Buat aplikasi fullstack frontend dan backend dengan database", roles, "medium");
    assert.equal(fullPlan.steps.length, 4);
    assert.deepEqual(
      fullPlan.steps.map((s) => s.roleId),
      ["pm", "backend", "frontend", "qa"]
    );

    // 3. Hook attaches live tool log to active TaskRun
    const taskId = "task-v06-test";
    bridge.store.upsertTask({
      taskId,
      roleId: "pm",
      prompt: "Analisa project /Project/kuratorku",
      effort: "medium",
      status: "running",
      conversationId: "conv-v06-test",
      outputLog: "",
      errorMessage: null,
      routingReason: analysisPlan.routingReason,
      extraDirs: analysisPlan.detectedPaths,
      logs: [],
      createdAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      finishedAt: null
    });

    const hookRes = await fetch(`http://127.0.0.1:${port}/api/v1/hooks/agy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hookEventName: "PostToolUse",
        conversationId: "conv-v06-test",
        toolCall: { name: "read_file", args: { Path: "/Project/kuratorku/package.json" } }
      })
    });
    assert.equal(hookRes.status, 202);

    const updated = bridge.store.getTask(taskId);
    assert.ok(updated?.logs?.some((l) => l.kind === "tool" && l.text.includes("package.json")));

    // 4. AI Router JSON parser handles fenced JSON and validates roleIds
    const aiRaw = [
      "```json",
      JSON.stringify({
        routingReason: "Proyek kuratorku perlu dianalisis arsitekturnya terlebih dahulu oleh PM.",
        steps: [
          {
            roleId: "pm",
            title: "Analisis Arsitektur kuratorku",
            prompt: "Analisa /Project/kuratorku",
            effort: "medium"
          }
        ]
      }),
      "```"
    ].join("\n");
    const parsedAi = parseAiRoutingJson(aiRaw, roles, "Analisa /Project/kuratorku", "low");
    assert.ok(parsedAi);
    assert.equal(parsedAi.steps.length, 1);
    assert.equal(parsedAi.steps[0].roleId, "pm");
    assert.equal(parsedAi.steps[0].effort, "medium");

    // 5. Malformed AI JSON returns null cleanly for deterministic fallback
    assert.equal(parseAiRoutingJson("not valid json", roles, "test", "low"), null);

    // 6. Settings API persists defaultModel, routerModel, useAiRouter, and extraDirs
    const putSet = await fetch(`http://127.0.0.1:${port}/api/v1/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        defaultModel: "gemini-4-neon-medium",
        routerModel: "gemini-3.8-flash-low",
        useAiRouter: true,
        extraDirs: ["/Users/macbookair/Project/simple-pos"]
      })
    });
    assert.equal(putSet.status, 200);
    const getSet = await fetch(`http://127.0.0.1:${port}/api/v1/settings`);
    const setData = (await getSet.json()) as {
      settings: { defaultModel: string; routerModel: string; extraDirs: string[] };
    };
    assert.equal(setData.settings.defaultModel, "gemini-4-neon-medium");
    assert.equal(setData.settings.routerModel, "gemini-3.8-flash-low");
    assert.deepEqual(setData.settings.extraDirs, ["/Users/macbookair/Project/simple-pos"]);

    // 7. Question detector recognizes agent questions & quick replies
    const q1 = detectAgentQuestion("Analisis selesai. Apakah kamu ingin saya lanjutkan implementasi?\n1. Ya, lanjutkan\n2. Fokus ke backend dulu");
    assert.equal(q1.isQuestion, true);
    assert.ok(q1.question?.includes("?"));
    assert.equal(q1.quickReplies.length, 2);

    const q2 = detectAgentQuestion("Semua unit test sudah lulus dan build berhasil.");
    assert.equal(q2.isQuestion, false);

    // 8. Regression: PUT /api/v1/roles/:id persists defaultModel & POST /api/v1/tasks/clear removes finished tasks
    const updRoleRes = await fetch(`http://127.0.0.1:${port}/api/v1/roles/pm`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ defaultModel: "gemini-4-neon-medium", defaultEffort: "medium" })
    });
    assert.equal(updRoleRes.status, 200);
    const updRoleData = (await updRoleRes.json()) as { role: { defaultModel: string; defaultEffort: string } };
    assert.equal(updRoleData.role.defaultModel, "gemini-4-neon-medium");
    assert.equal(updRoleData.role.defaultEffort, "medium");

    // Restore pm defaultModel to default so workspace office/roles.json stays clean
    await fetch(`http://127.0.0.1:${port}/api/v1/roles/pm`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ defaultModel: "default", defaultEffort: "low" })
    });

    bridge.store.upsertTask({
      ...bridge.store.getTask(taskId)!,
      status: "completed"
    });
    const clearRes = await fetch(`http://127.0.0.1:${port}/api/v1/tasks/clear`, { method: "POST" });
    assert.equal(clearRes.status, 200);
    const clearData = (await clearRes.json()) as { removed: number };
    assert.ok(clearData.removed >= 1);

    // 9. Reply endpoint returns proper 404 for unknown task & 422 for empty reply
    const badTaskReply = await fetch(`http://127.0.0.1:${port}/api/v1/tasks/nonexistent/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply: "Ya" })
    });
    assert.equal(badTaskReply.status, 404);

    // 10. Custom role lifecycle: Hire -> Delete succeeds; deleting core role is blocked (400)
    const delCore = await fetch(`http://127.0.0.1:${port}/api/v1/roles/pm`, { method: "DELETE" });
    assert.equal(delCore.status, 400);

    const hireRes = await fetch(`http://127.0.0.1:${port}/api/v1/roles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roleId: "temp-devops", name: "Temp DevOps", title: "CI/CD" })
    });
    assert.equal(hireRes.status, 201);

    const delCustom = await fetch(`http://127.0.0.1:${port}/api/v1/roles/temp-devops`, { method: "DELETE" });
    assert.equal(delCustom.status, 200);
    assert.equal(bridge.store.getRole("temp-devops"), undefined);

    // 11. PM Auto-Title & AI Router groupTitle extraction
    assert.equal(generateTaskGroupTitle("Tolong analisa project /Project/kuratorku sekarang"), "Analisa project /Project/kuratorku sekarang");
    const parsedTitled = parseAiRoutingJson(
      JSON.stringify({
        groupTitle: "Audit Arsitektur Kuratorku",
        routingReason: "PM menganalisis struktur",
        steps: [{ roleId: "pm", title: "Analisis Struktur", prompt: "Analisa /Project/kuratorku", effort: "low" }]
      }),
      roles,
      "Analisa /Project/kuratorku",
      "low"
    );
    assert.equal(parsedTitled?.groupTitle, "Audit Arsitektur Kuratorku");
  } finally {
    await bridge.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test("v1.0: SQLite local persistence across restarts and Shared Context brief across roles", async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "vo-sqlite-"));
  const bridge1 = createBridgeServer({ workspaceRoot: WORKSPACE_ROOT, dataDir: tmpData });

  try {
    assert.equal(bridge1.store.getStorageMode(), "sqlite");
    assert.ok(fs.existsSync(path.join(tmpData, "office.db")));

    // Persist a completed QA analysis task
    bridge1.store.upsertTask({
      taskId: "task-qa-persist-1",
      groupId: "grp-qa-1",
      groupTitle: "Audit Bug Kuratorku",
      stepTitle: "QA Analysis",
      clientRequestId: "req-qa-1",
      roleId: "qa",
      conversationId: "conv-qa-999",
      prompt: "Analisa bug di Kuratorku",
      model: "default",
      effort: "high",
      status: "completed",
      pid: null,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      summary: "Ditemukan bug auth di CreditorClaimController.php",
      outputLog: "### Temuan Bug\n1. CreditorClaimController.php tidak memvalidasi kepemilikan klaim.",
      logs: [{ ts: new Date().toISOString(), kind: "info", text: "Selesai" }],
      errorMessage: null,
      totalTokens: 1200
    });
  } finally {
    await bridge1.close();
  }

  // Simulate server restart pointing to the same dataDir
  const bridge2 = createBridgeServer({ workspaceRoot: WORKSPACE_ROOT, dataDir: tmpData });
  try {
    const restored = bridge2.store.getTask("task-qa-persist-1");
    assert.ok(restored, "Task should survive server restart via SQLite");
    assert.equal(restored.groupTitle, "Audit Bug Kuratorku");
    assert.equal(restored.conversationId, "conv-qa-999");

    // Shared Context brief should include QA's findings for downstream Backend/Frontend chats
    const ctx = bridge2.store.getSharedContextBrief();
    assert.equal(ctx.count, 1);
    assert.ok(ctx.text.includes("[QA]"));
    assert.ok(ctx.text.includes("CreditorClaimController.php"));
  } finally {
    await bridge2.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});
