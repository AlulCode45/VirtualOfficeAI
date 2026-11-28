import React, { useEffect, useMemo, useState } from "react";
import type { AgentRuntimeState, OfficeEvent, RoleProfile, TaskRun } from "@vo/shared";
import { FormattedOutput } from "./FormattedOutput";

interface WorkTimelinePanelProps {
  workspaceName: string;
  roles: RoleProfile[];
  agents: AgentRuntimeState[];
  tasks: TaskRun[];
  events: OfficeEvent[];
  onCancelTask: (taskId: string) => void;
  onClose: () => void;
  onReplayStarted: (msg: string) => void;
}

const PIPELINE_ORDER = ["pm", "backend", "frontend", "qa"];

function formatDuration(startIso: string, endIso: string | null): string {
  const start = Date.parse(startIso);
  const end = endIso ? Date.parse(endIso) : Date.now();
  if (Number.isNaN(start)) return "-";
  const sec = Math.max(0, Math.floor((end - start) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export const WorkTimelinePanel: React.FC<WorkTimelinePanelProps> = ({
  workspaceName,
  roles,
  agents,
  tasks,
  events,
  onCancelTask,
  onClose,
  onReplayStarted
}) => {
  const [tab, setTab] = useState<"timeline" | "log" | "replay">("timeline");
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  // Replay state
  const [replayDays, setReplayDays] = useState<Array<{ date: string; count: number }>>([]);
  const [replayDate, setReplayDate] = useState("");
  const [replaySpeed, setReplaySpeed] = useState(2);

  useEffect(() => {
    const hasRunning = tasks.some((t) => t.status === "running");
    if (!hasRunning) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [tasks]);

  useEffect(() => {
    if (tab !== "replay") return;
    fetch("/api/v1/replay/days")
      .then((r) => (r.ok ? r.json() : { days: [] }))
      .then((d: { days?: Array<{ date: string; count: number }> }) => {
        const list = d.days ?? [];
        setReplayDays(list);
        if (list.length > 0 && !replayDate) setReplayDate(list[0].date);
      })
      .catch(() => {});
  }, [tab, replayDate]);

  // Chronological order (Step 1 -> Step 2 -> Step 3 -> ...) so reading flow is natural top-to-bottom
  const orderedTasks = useMemo(
    () => tasks.slice().sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)),
    [tasks]
  );

  // Auto-expand latest active or completed task
  const activeOrLatestId = useMemo(() => {
    const running = orderedTasks.find((t) => t.status === "running");
    if (running) return running.taskId;
    return orderedTasks.length > 0 ? orderedTasks[orderedTasks.length - 1].taskId : null;
  }, [orderedTasks]);

  const totalTokens = useMemo(
    () => tasks.reduce((sum, t) => sum + (Number(t.totalTokens) || 0), 0),
    [tasks]
  );

  const roleMap = useMemo(() => new Map(roles.map((r) => [r.roleId, r])), [roles]);

  // Compute pipeline step status for the visual stepper (PM -> Backend -> Frontend -> QA)
  const pipelineStatus = useMemo(() => {
    return PIPELINE_ORDER.map((rid) => {
      const roleTasks = orderedTasks.filter((t) => t.roleId === rid);
      const latest = roleTasks[roleTasks.length - 1];
      const ag = agents.find((a) => a.roleId === rid);
      const status =
        latest?.status === "running" || (ag && ag.state !== "idle" && ag.state !== "done" && ag.state !== "error")
          ? "running"
          : latest?.status === "completed" || ag?.state === "done"
            ? "done"
            : latest?.status === "failed" || ag?.state === "error"
              ? "failed"
              : "idle";
      return { roleId: rid, name: roleMap.get(rid)?.name ?? rid.toUpperCase(), status };
    });
  }, [orderedTasks, agents, roleMap]);

  return (
    <aside className="timeline-drawer" aria-label="Urutan Kerja & Output Tim AI">
      <div className="drawer-header">
        <div>
          <div className="drawer-title-row">
            <strong>Urutan Kerja Tim AI</strong>
            <span className="ws-badge">{workspaceName}</span>
          </div>
          <div className="cmd-sub">
            {tasks.length} langkah &bull; {totalTokens.toLocaleString("id-ID")} token
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <a href="http://127.0.0.1:4174/" target="_blank" rel="noreferrer" className="btn-popout">
            Monitor &#8599;
          </a>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Tutup Panel">
            &times;
          </button>
        </div>
      </div>

      {/* Visual Stepper: PM -> Backend -> Frontend -> QA */}
      <div className="pipeline-stepper" aria-label="Alur Pengerjaan Urut">
        {pipelineStatus.map((step, i) => (
          <React.Fragment key={step.roleId}>
            <div className={`step-node step-${step.status}`}>
              <span className="step-icon">
                {step.status === "done"
                  ? "✓"
                  : step.status === "running"
                    ? "●"
                    : step.status === "failed"
                      ? "!"
                      : i + 1}
              </span>
              <span className="step-label">{step.roleId.toUpperCase()}</span>
            </div>
            {i < pipelineStatus.length - 1 && <span className="step-arrow">&rarr;</span>}
          </React.Fragment>
        ))}
      </div>

      <div className="srv-filters">
        <button
          type="button"
          className={`srv-chip ${tab === "timeline" ? "active" : ""}`}
          onClick={() => setTab("timeline")}
        >
          1. HASIL &amp; URUTAN ({orderedTasks.length})
        </button>
        <button
          type="button"
          className={`srv-chip ${tab === "log" ? "active" : ""}`}
          onClick={() => setTab("log")}
        >
          2. LIVE FEED ({events.length})
        </button>
        <button
          type="button"
          className={`srv-chip ${tab === "replay" ? "active" : ""}`}
          onClick={() => setTab("replay")}
        >
          3. REPLAY
        </button>
      </div>

      <div className="drawer-scroll">
        {tab === "timeline" && (
          orderedTasks.length === 0 ? (
            <div className="empty-guide-card">
              <strong>Siap menerima perintah!</strong>
              <p>
                Cukup ketik perintah di <strong>Command Bar bawah</strong> (semudah <code>agy</code> CLI):
              </p>
              <ul>
                <li>Pilih <strong>★ Tim Urut</strong> untuk mengerjakan otomatis dari <code>PM &rarr; Backend &rarr; Frontend &rarr; QA</code> secara berurutan.</li>
                <li>Atau pilih 1 role spesifik (<code>PM / BE / FE / QA</code>) untuk tugas cepat.</li>
              </ul>
            </div>
          ) : (
            orderedTasks.map((t, idx) => {
              const isOpen = (expandedTaskId ?? activeOrLatestId) === t.taskId;
              const role = roleMap.get(t.roleId);
              return (
                <div key={t.taskId} className={`timeline-step-card st-border-${t.status}`}>
                  <div
                    className="timeline-step-head"
                    onClick={() => setExpandedTaskId(isOpen ? "" : t.taskId)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setExpandedTaskId(isOpen ? "" : t.taskId);
                    }}
                  >
                    <div className="step-head-left">
                      <span
                        className="step-num-badge"
                        style={{ background: role?.avatarTheme.shirt ?? "#0F766E" }}
                      >
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="step-head-title">
                          <strong>{role?.name ?? t.roleId.toUpperCase()}</strong>
                          <span className={`srv-badge srv-st-${t.status}`}>{t.status}</span>
                        </div>
                        <div className="cmd-sub">
                          {formatDuration(t.startedAt, t.finishedAt)} &bull; {t.effort}
                          {t.totalTokens != null ? ` • ${t.totalTokens.toLocaleString("id-ID")} tok` : ""}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {t.status === "running" && (
                        <button
                          type="button"
                          className="btn-cancel"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCancelTask(t.taskId);
                          }}
                        >
                          Stop
                        </button>
                      )}
                      <span className="cmd-sub">{isOpen ? "▾" : "▸"}</span>
                    </div>
                  </div>

                  <p className="timeline-prompt">{t.prompt}</p>

                  {t.filesTouched && t.filesTouched.length > 0 && (
                    <div className="files-strip">
                      {t.filesTouched.map((f) => (
                        <code key={f} className="file-pill">{f}</code>
                      ))}
                    </div>
                  )}

                  {isOpen && (
                    <div style={{ marginTop: 6 }}>
                      {t.outputLog ? (
                        <FormattedOutput
                          text={t.outputLog}
                          title={`Langkah #${idx + 1} — ${role?.name ?? t.roleId.toUpperCase()}`}
                        />
                      ) : t.status === "running" ? (
                        <div className="running-indicator">Agent sedang bekerja & menyusun jawaban...</div>
                      ) : t.errorMessage ? (
                        <p className="feedback feedback-err">{t.errorMessage}</p>
                      ) : (
                        <p className="cmd-sub">{t.summary || "Selesai."}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )
        )}

        {tab === "log" && (
          <div className="feed-list">
            {events.length === 0 ? (
              <p className="empty-state">Belum ada event realtime.</p>
            ) : (
              events
                .slice()
                .reverse()
                .slice(0, 40)
                .map((ev) => (
                  <div key={ev.eventId} className="feed-item">
                    <div className="feed-meta">
                      <span className="feed-role">{ev.roleId.toUpperCase()}</span>
                      <span className="feed-time">{ev.timestamp.slice(11, 19)}</span>
                    </div>
                    <p className="feed-summary">{ev.payload.summary}</p>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === "replay" && (
          <div className="dispatch-form">
            <select value={replayDate} onChange={(e) => setReplayDate(e.target.value)}>
              {replayDays.length === 0 ? (
                <option value="">Belum ada log rekaman</option>
              ) : (
                replayDays.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.date} ({d.count} events)
                  </option>
                ))
              )}
            </select>
            <div className="form-footer">
              <select value={replaySpeed} onChange={(e) => setReplaySpeed(Number(e.target.value))}>
                <option value={1}>Speed: 1x</option>
                <option value={2}>Speed: 2x</option>
                <option value={4}>Speed: 4x</option>
              </select>
              <button
                type="button"
                className="btn-primary"
                disabled={!replayDate}
                onClick={async () => {
                  await fetch("/api/v1/replay/play", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ date: replayDate, speed: replaySpeed })
                  });
                  onReplayStarted(`Memutar ulang log ${replayDate} (${replaySpeed}x)`);
                }}
              >
                &#9654; Putar di Kantor
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
