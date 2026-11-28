import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  AgentRuntimeState,
  EffortLevel,
  OfficeEvent,
  OfficeSnapshot,
  RoleProfile,
  TaskRun,
  WsMessage
} from "@vo/shared";
import { OfficeCanvas } from "./canvas/OfficeCanvas";
import { getStateMeta } from "./canvas/pixelSprites";
import type { LightingMode } from "./canvas/pixelOfficeBg";

export const App: React.FC = () => {
  const [roles, setRoles] = useState<RoleProfile[]>([]);
  const [agents, setAgents] = useState<AgentRuntimeState[]>([]);
  const [events, setEvents] = useState<OfficeEvent[]>([]);
  const [tasks, setTasks] = useState<TaskRun[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("backend");
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lightingMode, setLightingMode] = useState<LightingMode>("day");

  // Task dispatch form state
  const [prompt, setPrompt] = useState("");
  const [effort, setEffort] = useState<EffortLevel>("low");
  const [dispatching, setDispatching] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const reconnectTimer = useRef<number | null>(null);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let attempt = 0;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      setWsStatus("connecting");
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${window.location.host}/ws/office`);

      ws.onopen = () => {
        attempt = 0;
        setWsStatus("connected");
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as WsMessage;
          if (msg.type === "snapshot") {
            const snap: OfficeSnapshot = msg.data;
            setRoles(snap.roles);
            setAgents(snap.agents);
            setEvents(snap.recentEvents);
            setTasks(snap.tasks);
          } else if (msg.type === "event") {
            setEvents((prev) => [...prev.slice(-119), msg.data]);
            setAgents((prev) => {
              const idx = prev.findIndex((a) => a.agentId === msg.agent.agentId);
              if (idx === -1) return [...prev, msg.agent];
              const copy = prev.slice();
              copy[idx] = msg.agent;
              return copy;
            });
          } else if (msg.type === "task_updated") {
            setTasks((prev) => {
              const idx = prev.findIndex((t) => t.taskId === msg.data.taskId);
              if (idx === -1) return [msg.data, ...prev].slice(0, 40);
              const copy = prev.slice();
              copy[idx] = msg.data;
              return copy;
            });
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsStatus("disconnected");
        const delay = Math.min(1000 * Math.pow(2, attempt), 8000);
        attempt += 1;
        reconnectTimer.current = window.setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      ws?.close();
    };
  }, []);

  const selectedRole = useMemo(
    () => roles.find((r) => r.roleId === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  const selectedAgent = useMemo(
    () => agents.find((a) => a.roleId === selectedRole?.roleId) ?? null,
    [agents, selectedRole]
  );

  const selectedRoleTasks = useMemo(
    () => tasks.filter((t) => t.roleId === selectedRole?.roleId).slice(0, 5),
    [tasks, selectedRole]
  );

  useEffect(() => {
    if (selectedRole) {
      setEffort(selectedRole.defaultEffort);
    }
  }, [selectedRole?.roleId]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;
    if (!prompt.trim()) {
      setFeedback({ kind: "err", text: "Prompt tugas tidak boleh kosong." });
      return;
    }
    setDispatching(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientRequestId: crypto.randomUUID(),
          roleId: selectedRole.roleId,
          prompt: prompt.trim(),
          effort
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "err", text: data.error || "Gagal mengirim tugas ke agy." });
      } else {
        setPrompt("");
        setFeedback({ kind: "ok", text: `Tugas dikirim ke ${selectedRole.name} (effort: ${effort}).` });
      }
    } catch {
      setFeedback({ kind: "err", text: "Bridge Server tidak dapat dihubungi." });
    } finally {
      setDispatching(false);
    }
  };

  const handleCancelTask = async (taskId: string) => {
    await fetch(`/api/v1/tasks/${taskId}/cancel`, { method: "POST" });
  };

  const handleSimulate = async () => {
    setFeedback(null);
    await fetch("/api/v1/simulate", { method: "POST" });
  };

  return (
    <div className="app-layout">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-dot" />
          <div>
            <h1>Virtual Office AI</h1>
            <p className="subtitle">Antigravity CLI (`agy`) Realtime 2D HQ &bull; Zero-Token Observer</p>
          </div>
        </div>
        <div className="topbar-actions">
          <span className={`status-pill status-${wsStatus}`}>
            {wsStatus === "connected" ? "Live Connected" : wsStatus === "connecting" ? "Connecting..." : "Reconnecting..."}
          </span>
          <a
            href="http://127.0.0.1:4174/"
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
            style={{ textDecoration: "none" }}
          >
            Task Monitor &#8599;
          </a>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setLightingMode((m) => (m === "day" ? "night" : "day"))}
          >
            {lightingMode === "day" ? "Mode: Siang" : "Mode: Malam"}
          </button>
          <button type="button" className="btn-secondary" onClick={handleSimulate}>
            Simulate Office (0 Token)
          </button>
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => setReducedMotion(e.target.checked)}
            />
            Reduced Motion
          </label>
        </div>
      </header>

      <main className="main-grid">
        <section className="stage-panel">
          <div className="role-strip" role="tablist" aria-label="Pilih Role Agent">
            {roles.map((r) => {
              const ag = agents.find((a) => a.roleId === r.roleId);
              const meta = getStateMeta(ag?.state ?? "idle");
              const isSelected = selectedRole?.roleId === r.roleId;
              return (
                <button
                  key={r.roleId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`role-chip ${isSelected ? "active" : ""}`}
                  onClick={() => setSelectedRoleId(r.roleId)}
                >
                  <span className="role-dot" style={{ background: r.avatarTheme.shirt }} />
                  <span>{r.name}</span>
                  <span className="mini-badge" style={{ background: meta.bg, color: meta.fg }}>
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>

          <OfficeCanvas
            roles={roles}
            agents={agents}
            selectedRoleId={selectedRole?.roleId ?? null}
            reducedMotion={reducedMotion}
            lightingMode={lightingMode}
            onSelectRole={setSelectedRoleId}
          />
        </section>

        <aside className="sidebar-panel">
          {selectedRole && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h2>{selectedRole.name}</h2>
                  <p className="muted">{selectedRole.title}</p>
                </div>
                <span
                  className="mini-badge"
                  style={{
                    background: getStateMeta(selectedAgent?.state ?? "idle").bg,
                    color: getStateMeta(selectedAgent?.state ?? "idle").fg
                  }}
                >
                  {getStateMeta(selectedAgent?.state ?? "idle").label}
                </span>
              </div>

              <div className="meta-row">
                <span>Mode: <code>{selectedRole.executionMode}</code></span>
                <span>SOP: <code>{selectedRole.skillPath.split("/").slice(-2).join("/")}</code></span>
              </div>

              <form onSubmit={handleDispatch} className="dispatch-form">
                <label htmlFor="task-prompt" className="field-label">
                  Tugaskan ke {selectedRole.name} (via lokal <code>agy</code>)
                </label>
                <textarea
                  id="task-prompt"
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={`Contoh: Review file atau jalankan test sesuai SOP ${selectedRole.name}...`}
                />
                <div className="form-footer">
                  <select
                    aria-label="Effort Level"
                    value={effort}
                    onChange={(e) => setEffort(e.target.value as EffortLevel)}
                  >
                    <option value="low">Effort: Low (Hemat Token)</option>
                    <option value="medium">Effort: Medium</option>
                    <option value="high">Effort: High</option>
                  </select>
                  <button type="submit" className="btn-primary" disabled={dispatching}>
                    {dispatching ? "Mengirim..." : "Kirim Tugas"}
                  </button>
                </div>
                {feedback && (
                  <p className={`feedback ${feedback.kind === "err" ? "feedback-err" : "feedback-ok"}`}>
                    {feedback.text}
                  </p>
                )}
              </form>

              {selectedRoleTasks.length > 0 && (
                <div className="task-list">
                  <h3>Riwayat Tugas ({selectedRole.name})</h3>
                  {selectedRoleTasks.map((t) => (
                    <div key={t.taskId} className="task-item">
                      <div className="task-top">
                        <strong>{t.status.toUpperCase()}</strong>
                        {t.status === "running" && (
                          <button
                            type="button"
                            className="btn-cancel"
                            onClick={() => handleCancelTask(t.taskId)}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      <p className="task-prompt-preview">{t.prompt}</p>
                      {t.summary && <p className="task-summary">{t.summary}</p>}
                      {t.errorMessage && <p className="task-error">{t.errorMessage}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="card feed-card">
            <div className="card-header">
              <h2>Live Activity Feed</h2>
              <span className="muted">{events.length} events</span>
            </div>
            <div className="feed-list">
              {events.length === 0 ? (
                <p className="empty-state">
                  Belum ada aktivitas. Jalankan <code>agy</code> di terminal atau klik{" "}
                  <strong>Simulate Office (0 Token)</strong> di kanan atas.
                </p>
              ) : (
                events
                  .slice()
                  .reverse()
                  .slice(0, 40)
                  .map((ev) => {
                    const meta = getStateMeta(ev.payload.mappedState);
                    return (
                      <div key={ev.eventId} className="feed-item">
                        <div className="feed-meta">
                          <span className="feed-role">{ev.roleId.toUpperCase()}</span>
                          <span className="mini-badge" style={{ background: meta.bg, color: meta.fg }}>
                            {meta.label}
                          </span>
                          <span className="feed-time">{ev.timestamp.slice(11, 19)}</span>
                        </div>
                        <p className="feed-summary">{ev.payload.summary}</p>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
