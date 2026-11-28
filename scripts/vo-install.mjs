#!/usr/bin/env node
/**
 * Virtual Office AI - Cross-Project Installer
 * Installs Virtual Office observer hooks (.agents/hooks.json) and vo-role-* skills
 * into any target project directory without overwriting existing unrelated hooks.
 *
 * Usage:
 *   npm run vo:install -- /path/to/your-project
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VO_ROOT = path.resolve(__dirname, "..");
const HOOK_SCRIPT = path.join(VO_ROOT, "scripts", "vo-hook.mjs");

const argv = process.argv.slice(2);
if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
  console.log(`Virtual Office AI Cross-Project Installer
Usage:
  npm run vo:install -- /path/to/target-project

What it does:
  1. Merges "virtual-office-observer" into <target>/.agents/hooks.json (preserving existing hooks)
  2. Copies vo-role-* role skills into <target>/.agents/skills/`);
  process.exit(0);
}

const targetDir = path.resolve(argv[0]);
if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
  console.error(`Error: Target directory not found: ${targetDir}`);
  process.exit(1);
}

const agentsDir = path.join(targetDir, ".agents");
const hooksFile = path.join(agentsDir, "hooks.json");
const skillsDest = path.join(agentsDir, "skills");
fs.mkdirSync(skillsDest, { recursive: true });

// 1. Merge hooks.json safely
let hooksJson = {};
if (fs.existsSync(hooksFile)) {
  try {
    hooksJson = JSON.parse(fs.readFileSync(hooksFile, "utf-8"));
  } catch {
    console.error(`Error: Existing ${hooksFile} is not valid JSON.`);
    process.exit(1);
  }
}

const hookCmd = `node "${HOOK_SCRIPT}"`;
hooksJson["virtual-office-observer"] = {
  enabled: true,
  SessionStart: [{ type: "command", command: hookCmd, timeout: 2 }],
  PreInvocation: [{ type: "command", command: hookCmd, timeout: 2 }],
  PreToolUse: [{ matcher: "*", hooks: [{ type: "command", command: hookCmd, timeout: 2 }] }],
  PostToolUse: [{ matcher: "*", hooks: [{ type: "command", command: hookCmd, timeout: 2 }] }],
  PostInvocation: [{ type: "command", command: hookCmd, timeout: 2 }],
  Stop: [{ type: "command", command: hookCmd, timeout: 2 }]
};

fs.writeFileSync(hooksFile, JSON.stringify(hooksJson, null, 2) + "\n", "utf-8");

// 2. Copy vo-role-* skills
const srcSkillsDir = path.join(VO_ROOT, ".agents", "skills");
let copied = 0;
if (fs.existsSync(srcSkillsDir)) {
  for (const entry of fs.readdirSync(srcSkillsDir)) {
    if (!entry.startsWith("vo-role-")) continue;
    const src = path.join(srcSkillsDir, entry);
    const dest = path.join(skillsDest, entry);
    if (fs.statSync(src).isDirectory()) {
      fs.cpSync(src, dest, { recursive: true });
      copied += 1;
    }
  }
}

console.log(`[OK] Installed Virtual Office AI into: ${targetDir}`);
console.log(`     - Hook merged : ${hooksFile}`);
console.log(`     - Role skills : ${copied} vo-role-* skills copied to ${skillsDest}`);
console.log(`     - Next step   : Run "npm run office" in VirtualOfficeAI, then use agy in ${targetDir}!`);
