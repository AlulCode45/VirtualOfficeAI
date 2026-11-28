import path from "node:path";
import { fileURLToPath } from "node:url";
import { createBridgeServer } from "./server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = process.env.VO_WORKSPACE_ROOT
  ? path.resolve(process.env.VO_WORKSPACE_ROOT)
  : path.resolve(__dirname, "..", "..", "..");

const host = "127.0.0.1";
const port = Number(process.env.VO_PORT ?? 4173);

const bridge = createBridgeServer({ workspaceRoot, host, port });

bridge.server.listen(port, host, () => {
  console.log(`Virtual Office Bridge running at http://${host}:${port} (workspace: ${workspaceRoot})`);
});

const handleSignal = async () => {
  console.log("\nShutting down Virtual Office Bridge...");
  await bridge.close();
  process.exit(0);
};

process.on("SIGINT", handleSignal);
process.on("SIGTERM", handleSignal);
