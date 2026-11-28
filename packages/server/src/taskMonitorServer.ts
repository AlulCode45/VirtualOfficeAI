import http from "node:http";

const HOST = "127.0.0.1";
const PORT = Number(process.env.VO_MONITOR_PORT ?? 4174);
const BRIDGE_PORT = Number(process.env.VO_PORT ?? 4173);
const OFFICE_URL = process.env.VO_OFFICE_URL ?? "http://127.0.0.1:5173";

function renderMonitorHtml(bridgePort: number, officeUrl: string): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Virtual Office AI - Live Task Monitor</title>
  <style>
    :root {
      --bg: #0f172a;
      --surface: #1e293b;
      --surface-2: #162033;
      --border: #334155;
      --ink: #f8fafc;
      --muted: #94a3b8;
      --accent: #14b8a6;
      --ok: #22c55e;
      --warn: #f59e0b;
      --err: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--ink);
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 14px 22px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      flex-wrap: wrap;
    }
    .brand { display: flex; align-items: center; gap: 10px; }
    .dot { width: 12px; height: 12px; border-radius: 3px; background: var(--accent); }
    h1 { margin: 0; font-size: 16px; }
    .sub { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
    .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .pill {
      font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px;
      background: #1e293b; border: 1px solid var(--border);
    }
    .pill.ok { background: rgba(34,197,94,0.16); color: #86efac; border-color: rgba(34,197,94,0.35); }
    .pill.err { background: rgba(239,68,68,0.16); color: #fca5a5; border-color: rgba(239,68,68,0.35); }
    .btn {
      font: inherit; font-size: 12px; font-weight: 600; padding: 6px 12px; border-radius: 8px;
      border: 1px solid var(--border); background: var(--surface-2); color: var(--ink);
      cursor: pointer; text-decoration: none;
    }
    .btn:hover { border-color: var(--accent); }
    .btn-danger { background: rgba(239,68,68,0.18); color: #fca5a5; border-color: rgba(239,68,68,0.4); }
    main { max-width: 1260px; margin: 0 auto; padding: 18px 22px; display: flex; flex-direction: column; gap: 16px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; }
    .kpi {
      background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 14px;
    }
    .kpi-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .kpi-val { font-size: 26px; font-weight: 800; margin-top: 4px; }
    .split { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(300px, 1fr); gap: 16px; }
    @media (max-width: 960px) { .split { grid-template-columns: 1fr; } }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 14px;
    }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
    .card-head h2 { margin: 0; font-size: 14px; }
    .filters { display: flex; gap: 6px; flex-wrap: wrap; }
    .chip {
      font-size: 11px; font-weight: 600; padding: 4px 9px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface-2); color: var(--muted); cursor: pointer;
    }
    .chip.active { background: var(--accent); color: #042f2e; border-color: var(--accent); }
    .task-list, .agent-list, .event-list { display: flex; flex-direction: column; gap: 10px; }
    .task-card {
      background: var(--surface-2); border: 1px solid var(--border); border-radius: 10px; padding: 12px;
    }
    .task-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .badge {
      font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; text-transform: uppercase;
    }
    .st-running { background: rgba(56,189,248,0.2); color: #7dd3fc; }
    .st-completed, .st-done { background: rgba(34,197,94,0.2); color: #86efac; }
    .st-failed, .st-error { background: rgba(239,68,68,0.2); color: #fca5a5; }
    .st-cancelled { background: rgba(148,163,184,0.2); color: #cbd5e1; }
    .st-waiting_input { background: rgba(251,191,36,0.22); color: #fde68a; border: 1px solid rgba(251,191,36,0.45); }
    .st-queued, .st-thinking, .st-typing, .st-reading, .st-talking { background: rgba(245,158,11,0.2); color: #fcd34d; }
    .st-idle { background: rgba(148,163,184,0.16); color: #94a3b8; }
    .meta { font-size: 11px; color: var(--muted); margin-top: 6px; display: flex; gap: 12px; flex-wrap: wrap; font-family: ui-monospace, monospace; }
    .prompt { margin: 8px 0 0; font-size: 13px; line-height: 1.45; }
    .summary { margin: 6px 0 0; font-size: 12px; color: #86efac; }
    .err-msg { margin: 6px 0 0; font-size: 12px; color: #fca5a5; }
    .agent-row {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      padding: 8px 10px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px;
    }
    .event-item {
      padding: 8px; border-bottom: 1px solid var(--border); font-size: 12px;
    }
    .empty { font-size: 13px; color: var(--muted); padding: 14px 4px; }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <div class="dot"></div>
      <div>
        <h1>Virtual Office AI &mdash; Live Task Monitor Server</h1>
        <p class="sub">Realtime process &amp; session tracker (127.0.0.1:${PORT} &rarr; Bridge 127.0.0.1:${bridgePort}) &bull; 0 Token Overhead</p>
      </div>
    </div>
    <div class="actions">
      <span id="ws-pill" class="pill">Connecting...</span>
      <button id="btn-sim" class="btn" type="button">Simulate Activity (0 Token)</button>
      <a class="btn" href="${officeUrl}" target="_blank" rel="noreferrer">Buka 2D Office HQ &nearr;</a>
    </div>
  </header>

  <main>
    <section class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Running Tasks</div><div id="kpi-running" class="kpi-val">0</div></div>
      <div class="kpi"><div class="kpi-label">Active Agents</div><div id="kpi-agents" class="kpi-val">0</div></div>
      <div class="kpi"><div class="kpi-label">Completed Tasks</div><div id="kpi-done" class="kpi-val">0</div></div>
      <div class="kpi"><div class="kpi-label">Failed / Cancelled</div><div id="kpi-fail" class="kpi-val">0</div></div>
      <div class="kpi"><div class="kpi-label">Tracked Tokens</div><div id="kpi-tokens" class="kpi-val">0</div></div>
    </section>

    <section class="split">
      <div class="card">
        <div class="card-head">
          <h2>Dispatched Tasks (Orchestrator)</h2>
          <div class="filters" id="status-filters">
            <button class="chip active" data-filter="all">All</button>
            <button class="chip" data-filter="running">Running</button>
            <button class="chip" data-filter="waiting_input">Waiting Input</button>
            <button class="chip" data-filter="completed">Completed</button>
            <button class="chip" data-filter="failed">Failed</button>
            <button class="chip" data-filter="cancelled">Cancelled</button>
          </div>
        </div>
        <div id="task-list" class="task-list"></div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="card">
          <div class="card-head">
            <h2>Active Agents &amp; Terminal Sessions</h2>
          </div>
          <div id="agent-list" class="agent-list"></div>
        </div>

        <div class="card">
          <div class="card-head">
            <h2>Recent Realtime Events</h2>
            <span id="evt-count" class="sub">0 events</span>
          </div>
          <div id="event-list" class="event-list" style="max-height:320px;overflow-y:auto;"></div>
        </div>
      </div>
    </section>
  </main>

  <script>
    const BRIDGE_HTTP = "http://127.0.0.1:${bridgePort}";
    const BRIDGE_WS = "ws://127.0.0.1:${bridgePort}/ws/office";

    let state = { roles: [], agents: [], tasks: [], recentEvents: [] };
    let filterStatus = "all";

    function esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
    }

    function fmtDuration(startIso, endIso) {
      const start = Date.parse(startIso);
      const end = endIso ? Date.parse(endIso) : Date.now();
      if (Number.isNaN(start)) return "-";
      const sec = Math.max(0, Math.floor((end - start) / 1000));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return m > 0 ? m + "m " + s + "s" : s + "s";
    }

    async function cancelTask(taskId) {
      await fetch(BRIDGE_HTTP + "/api/v1/tasks/" + encodeURIComponent(taskId) + "/cancel", { method: "POST" });
    }
    window.cancelTask = cancelTask;

    function render() {
      const tasks = state.tasks.slice().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
      const running = tasks.filter((t) => t.status === "running").length;
      const done = tasks.filter((t) => t.status === "completed").length;
      const fail = tasks.filter((t) => t.status === "failed" || t.status === "cancelled").length;
      const activeAgents = state.agents.filter((a) => a.state !== "idle").length;
      const totalTokens = tasks.reduce((acc, t) => acc + (Number(t.totalTokens) || 0), 0);

      document.getElementById("kpi-running").textContent = String(running);
      document.getElementById("kpi-agents").textContent = String(activeAgents);
      document.getElementById("kpi-done").textContent = String(done);
      document.getElementById("kpi-fail").textContent = String(fail);
      document.getElementById("kpi-tokens").textContent = totalTokens.toLocaleString("id-ID");

      const visibleTasks = filterStatus === "all" ? tasks : tasks.filter((t) => t.status === filterStatus);
      const taskEl = document.getElementById("task-list");
      if (visibleTasks.length === 0) {
        taskEl.innerHTML = '<div class="empty">Belum ada task pada filter ini. Kirim task dari 2D Office HQ atau jalankan agy di terminal.</div>';
      } else {
        taskEl.innerHTML = visibleTasks.map((t) => \`
          <div class="task-card">
            <div class="task-row">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="badge st-\${esc(t.status)}">\${esc(t.status)}</span>
                <strong>\${esc(t.roleId.toUpperCase())}</strong>
                <span class="sub">\${esc(t.taskId)}</span>
              </div>
              \${t.status === "running" ? \`<button class="btn btn-danger" onclick="cancelTask('\${esc(t.taskId)}')">Cancel PID \${esc(t.pid ?? "-")}</button>\` : ""}
            </div>
            <p class="prompt">\${esc(t.prompt)}</p>
            \${t.summary ? \`<p class="summary">\${esc(t.summary)}</p>\` : ""}
            \${t.errorMessage ? \`<p class="err-msg">\${esc(t.errorMessage)}</p>\` : ""}
            <div class="meta">
              <span>Duration: \${fmtDuration(t.startedAt, t.finishedAt)}</span>
              <span>Effort: \${esc(t.effort)}</span>
              <span>Tokens: \${t.totalTokens != null ? Number(t.totalTokens).toLocaleString("id-ID") : "-"}</span>
              <span>PID: \${esc(t.pid ?? "-")}</span>
            </div>
          </div>
        \`).join("");
      }

      const agentEl = document.getElementById("agent-list");
      agentEl.innerHTML = state.agents.map((a) => \`
        <div class="agent-row">
          <div>
            <strong>\${esc(a.roleId.toUpperCase())}</strong>
            <div class="sub">\${esc(a.speechText || "Menunggu tugas...")}</div>
          </div>
          <span class="badge st-\${esc(a.state)}">\${esc(a.state)}</span>
        </div>
      \`).join("");

      const evts = state.recentEvents.slice().reverse().slice(0, 30);
      document.getElementById("evt-count").textContent = state.recentEvents.length + " events";
      const evtEl = document.getElementById("event-list");
      evtEl.innerHTML = evts.length === 0
        ? '<div class="empty">Belum ada event.</div>'
        : evts.map((e) => \`
            <div class="event-item">
              <div class="task-row">
                <strong>\${esc(e.roleId.toUpperCase())}</strong>
                <span class="sub">\${esc(e.timestamp.slice(11, 19))}</span>
              </div>
              <div style="margin-top:3px;">\${esc(e.payload?.summary || e.eventType)}</div>
            </div>
          \`).join("");
    }

    document.getElementById("status-filters").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-filter]");
      if (!btn) return;
      filterStatus = btn.dataset.filter;
      document.querySelectorAll("#status-filters .chip").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      render();
    });

    document.getElementById("btn-sim").addEventListener("click", () => {
      fetch(BRIDGE_HTTP + "/api/v1/simulate", { method: "POST" });
    });

    function connect() {
      const pill = document.getElementById("ws-pill");
      pill.textContent = "Connecting...";
      pill.className = "pill";
      const ws = new WebSocket(BRIDGE_WS);
      ws.onopen = () => {
        pill.textContent = "Live Connected";
        pill.className = "pill ok";
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "snapshot") {
          state = msg.data;
        } else if (msg.type === "event") {
          state.recentEvents = [...state.recentEvents.slice(-119), msg.data];
          const idx = state.agents.findIndex((a) => a.agentId === msg.agent.agentId);
          if (idx === -1) state.agents.push(msg.agent);
          else state.agents[idx] = msg.agent;
        } else if (msg.type === "task_updated") {
          const idx = state.tasks.findIndex((t) => t.taskId === msg.data.taskId);
          if (idx === -1) state.tasks.unshift(msg.data);
          else state.tasks[idx] = msg.data;
        }
        render();
      };
      ws.onclose = () => {
        pill.textContent = "Reconnecting...";
        pill.className = "pill err";
        setTimeout(connect, 1500);
      };
    }

    connect();
    // Refresh live elapsed duration every second when tasks are running
    setInterval(() => {
      if (state.tasks.some((t) => t.status === "running")) render();
    }, 1000);
  </script>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
  if (req.method === "GET" && urlObj.pathname === "/health") {
    const body = JSON.stringify({ status: "ok", port: PORT, bridgePort: BRIDGE_PORT });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(body);
    return;
  }
  const html = renderMonitorHtml(BRIDGE_PORT, OFFICE_URL);
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
});

server.listen(PORT, HOST, () => {
  console.log(`Virtual Office Task Monitor running at http://${HOST}:${PORT}/ (bridge: http://127.0.0.1:${BRIDGE_PORT})`);
});
