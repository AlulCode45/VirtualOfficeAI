#!/usr/bin/env node
/**
 * Virtual Office AI - 1-Command Launcher
 * Starts Bridge Server (4173), Task Monitor (4174), and Web 2D Office (5173) together.
 *
 * Usage:
 *   npm run office
 *   node scripts/start-office.mjs [--workspace /path/to/project]
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log(`Virtual Office AI Launcher
Usage:
  npm run office
  node scripts/start-office.mjs [--workspace /path/to/target-project]

Services launched:
  - Bridge & Orchestrator API : http://127.0.0.1:4173
  - Live Task Monitor Server  : http://127.0.0.1:4174/
  - Virtual Office 2D HQ      : http://127.0.0.1:5173/`);
  process.exit(0);
}

let workspaceRoot = REPO_ROOT;
const wsIdx = argv.indexOf("--workspace");
if (wsIdx !== -1 && argv[wsIdx + 1]) {
  workspaceRoot = path.resolve(argv[wsIdx + 1]);
  fs.mkdirSync(workspaceRoot, { recursive: true });
  const targetHooks = path.join(workspaceRoot, ".agents", "hooks.json");
  if (!fs.existsSync(targetHooks)) {
    console.log(`[AUTO-SETUP] Memasang hook & role skills ke ${workspaceRoot}...`);
    spawnSync("node", [path.join(REPO_ROOT, "scripts", "vo-install.mjs"), workspaceRoot], {
      stdio: "inherit"
    });
  }
  // Keep target project's git status clean by adding .vo-data/ to local .git/info/exclude
  const gitExclude = path.join(workspaceRoot, ".git", "info", "exclude");
  if (fs.existsSync(gitExclude)) {
    try {
      const content = fs.readFileSync(gitExclude, "utf-8");
      if (!content.includes(".vo-data")) {
        fs.appendFileSync(gitExclude, "\n# Virtual Office AI local SQLite & logs\n.vo-data/\n", "utf-8");
      }
    } catch {
      // Non-fatal
    }
  }
}

const env = { ...process.env, VO_WORKSPACE_ROOT: workspaceRoot };
const children = [
  { name: "bridge", cmd: "npm", args: ["run", "dev:server"] },
  { name: "monitor", cmd: "npm", args: ["run", "dev:monitor"] },
  { name: "web", cmd: "npm", args: ["run", "dev:web"] }
].map((svc) => {
  const child = spawn(svc.cmd, svc.args, { cwd: REPO_ROOT, env, stdio: "inherit" });
  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`[${svc.name}] exited with code ${code}`);
    }
  });
  return child;
});

console.log("\n========================================================");
console.log("  Virtual Office AI - All Services Starting");
console.log(`  Workspace : ${workspaceRoot}`);
console.log("  2D Office : http://127.0.0.1:5173/");
console.log("  Monitor   : http://127.0.0.1:4174/");
console.log("  Bridge    : http://127.0.0.1:4173");
console.log("  Press Ctrl+C to stop all services cleanly.");
console.log("========================================================\n");

const shutdown = () => {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(0), 400);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
