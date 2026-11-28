#!/usr/bin/env node
/**
 * Virtual Office AI - Antigravity Lifecycle Hook Forwarder
 * - Zero external dependencies (Node.js 20+ native fetch)
 * - Zero LLM token overhead (never injects systemMessage/injectSteps)
 * - Fail-open with hard 120ms timeout so agy is never blocked
 */

const PORT = process.env.VO_PORT || "4173";
const URL = process.env.VO_HOOK_URL || `http://127.0.0.1:${PORT}/api/v1/hooks/agy`;
const TIMEOUT_MS = Number(process.env.VO_HOOK_TIMEOUT_MS || "120");

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf-8").trim();
}

async function main() {
  let raw = "";
  let parsed = {};
  try {
    raw = await readStdin();
    if (raw) parsed = JSON.parse(raw);
  } catch {
    parsed = {};
  }

  const hookEventName = typeof parsed.hookEventName === "string" ? parsed.hookEventName : "";

  try {
    await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch {
    // Fail-open: never block or crash agy when Bridge Server is offline/slow
  }

  // Respect existing agy permission cache on PreToolUse; empty object for all other hooks
  if (hookEventName === "PreToolUse") {
    process.stdout.write(JSON.stringify({ decision: "ask" }) + "\n");
  } else {
    process.stdout.write("{}\n");
  }
}

main().catch(() => {
  process.stdout.write("{}\n");
  process.exit(0);
});
