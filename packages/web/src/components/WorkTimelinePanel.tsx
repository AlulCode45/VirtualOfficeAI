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
  onReplyTask: (taskId: string, reply: string) => Promise<void>;
  onRetryTask: (task: TaskRun) => void;
  onClose: () => void;
  onReplayStarted: (msg: string) => void;
}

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
  onReplyTask,
  onRetryTask,
  onClose,
  onReplayStarted
}) => {
  const [tab, setTab] = useState<"timeline" | "log" | "replay">("timeline");
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [expandedFeedGroupId, setExpandedFeedGroupId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingTaskId, setReplyingTaskId] = useState<string | null>(null);
  const [openFollowUpId, setOpenFollowUpId] = useState<string | null>(null);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const submitReply = async (taskId: string, text: string) => {
    const clean = text.trim();
    if (!clean || replyingTaskId) return;
    setReplyingTaskId(taskId);
    try {
      await onReplyTask(taskId, clean);
      setReplyDrafts((prev) => ({ ...prev, [taskId]: "" }));
      setOpenFollowUpId(null);
    } finally {
      setReplyingTaskId(null);
    }
  };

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

  // Group tasks by PM groupId so each user request is cleanly organized under its auto-generated title
  const taskGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        groupId: string;
        title: string;
        userPrompt: string;
        tasks: TaskRun[];
        status: TaskRun["status"];
        totalTokens: number;
        latestStartedAt: number;
      }
    >();
    for (const t of orderedTasks) {
      const gid = t.groupId || t.taskId;
      const existing = map.get(gid);
      if (!existing) {
        map.set(gid, {
          groupId: gid,
          title: t.groupTitle || t.prompt.slice(0, 56),
          userPrompt: t.prompt,
          tasks: [t],
          status: t.status,
          totalTokens: Number(t.totalTokens) || 0,
          latestStartedAt: Date.parse(t.startedAt) || 0
        });
      } else {
        existing.tasks.push(t);
        if (t.groupTitle && t.groupTitle.length > 2) existing.title = t.groupTitle;
        existing.totalTokens += Number(t.totalTokens) || 0;
        existing.latestStartedAt = Math.max(existing.latestStartedAt, Date.parse(t.startedAt) || 0);
      }
    }
    const list = Array.from(map.values()).map((g) => {
      if (g.tasks.some((x) => x.status === "waiting_input")) g.status = "waiting_input";
      else if (g.tasks.some((x) => x.status === "running")) g.status = "running";
      else if (g.tasks.some((x) => x.status === "failed")) g.status = "failed";
      else if (g.tasks.every((x) => x.status === "completed")) g.status = "completed";
      else g.status = g.tasks[g.tasks.length - 1].status;
      return g;
    });
    // Newest group at the top so the user immediately sees their latest request
    return list.sort((a, b) => b.latestStartedAt - a.latestStartedAt);
  }, [orderedTasks]);

  const activeOrLatestGroupId = useMemo(() => {
    const waiting = taskGroups.find((g) => g.status === "waiting_input");
    if (waiting) return waiting.groupId;
    const running = taskGroups.find((g) => g.status === "running");
    if (running) return running.groupId;
    return taskGroups[0]?.groupId ?? null;
  }, [taskGroups]);

  // Auto-expand waiting_input first, then running, then latest task
  const activeOrLatestId = useMemo(() => {
    const waiting = orderedTasks.find((t) => t.status === "waiting_input");
    if (waiting) return waiting.taskId;
    const running = orderedTasks.find((t) => t.status === "running");
    if (running) return running.taskId;
    return orderedTasks.length > 0 ? orderedTasks[orderedTasks.length - 1].taskId : null;
  }, [orderedTasks]);

  const totalTokens = useMemo(
    () => tasks.reduce((sum, t) => sum + (Number(t.totalTokens) || 0), 0),
    [tasks]
  );

  const totalFeedCount = useMemo(() => {
    const taskLogCount = orderedTasks.reduce((sum, t) => sum + 1 + (t.logs?.length ?? 0), 0);
    return taskLogCount + events.filter((e) => !e.taskId).length;
  }, [orderedTasks, events]);

  const roleMap = useMemo(() => new Map(roles.map((r) => [r.roleId, r])), [roles]);

  // 4-Stage Visual Flow: 1. Prompt -> 2. Assign Role -> 3. Eksekusi & Log -> 4. Output
  const latestTask = orderedTasks[orderedTasks.length - 1] ?? null;
  const stageStatuses = useMemo(() => {
    if (!latestTask) {
      return [
        { label: "Prompt", status: "idle" },
        { label: "Assign", status: "idle" },
        { label: "Eksekusi & Log", status: "idle" },
        { label: "Output", status: "idle" }
      ];
    }
    const isRunning = latestTask.status === "running";
    const isWaiting = latestTask.status === "waiting_input";
    const isFailed = latestTask.status === "failed";
    const isDone = latestTask.status === "completed";
    return [
      { label: "Prompt", status: "done" },
      { label: `Assign (${latestTask.roleId.toUpperCase()})`, status: "done" },
      { label: "Eksekusi & Log", status: isRunning ? "running" : isFailed ? "failed" : "done" },
      {
        label: isWaiting ? "✋ Jawab Agent" : "Output",
        status: isWaiting ? "waiting" : isDone ? "done" : isFailed ? "failed" : latestTask.outputLog ? "running" : "idle"
      }
    ];
  }, [latestTask]);

  return (
    <aside
      className="timeline-drawer"
      aria-label="Urutan Kerja & Output Tim AI"
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="drawer-header">
        <div>
          <div className="drawer-title-row">
            <strong>Alur Kerja &amp; Output AI</strong>
            <span className="ws-badge">{workspaceName}</span>
          </div>
          <div className="cmd-sub">
            {tasks.length} langkah &bull; {totalTokens.toLocaleString("id-ID")} token
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {orderedTasks.some((t) => t.status === "completed" || t.status === "failed" || t.status === "cancelled") && (
            <button
              type="button"
              className="btn-ghost-xs"
              title="Hapus riwayat tugas yang sudah selesai"
              onClick={() => {
                fetch("/api/v1/tasks/clear", { method: "POST" }).catch(() => {});
              }}
            >
              Bersihkan
            </button>
          )}
          <a href="http://127.0.0.1:4174/" target="_blank" rel="noreferrer" className="btn-popout">
            Monitor &#8599;
          </a>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Tutup Panel">
            &times;
          </button>
        </div>
      </div>

      {/* 4-Stage Flow Bar: Prompt -> Assign -> Eksekusi & Log -> Output */}
      <div className="pipeline-stepper" aria-label="Alur 4 Tahap">
        {stageStatuses.map((step, i) => (
          <React.Fragment key={step.label}>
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
              <span className="step-label">{step.label}</span>
            </div>
            {i < stageStatuses.length - 1 && <span className="step-arrow">&rarr;</span>}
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
          2. LIVE FEED ({totalFeedCount})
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
                <li>Pilih <strong>🧠 AI Auto-Assign</strong> agar AI otomatis menganalisis prompt, memilih role paling tepat, menampilkan live log, dan output jelas.</li>
                <li>Atau klik 1 role spesifik (<code>Owner / PM / BE / FE / QA</code>) untuk mengirim perintah langsung.</li>
              </ul>
            </div>
          ) : (
            taskGroups.map((group) => {
              const groupOpen = (expandedGroupId ?? activeOrLatestGroupId) === group.groupId;
              const groupRoles = Array.from(new Set(group.tasks.map((x) => x.roleId.toUpperCase())));
              return (
                <div key={group.groupId} className={`pm-group-card pm-group-${group.status}`}>
                  <div
                    className="pm-group-head"
                    onClick={() => setExpandedGroupId(groupOpen ? "" : group.groupId)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setExpandedGroupId(groupOpen ? "" : group.groupId);
                    }}
                  >
                    <div className="pm-group-left">
                      <span className="pm-folder-icon" aria-hidden="true">📁</span>
                      <div className="pm-group-meta">
                        <div className="pm-group-title-row">
                          <strong className="pm-group-title">{group.title}</strong>
                          <span className={`srv-badge srv-st-${group.status}`}>
                            {group.status === "waiting_input" ? "✋ butuh jawaban" : group.status}
                          </span>
                        </div>
                        <div className="cmd-sub">
                          {group.tasks.length} langkah &bull; {groupRoles.join(" → ")}
                          {group.totalTokens > 0 ? ` • ${group.totalTokens.toLocaleString("id-ID")} tok` : ""}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`expand-toggle-btn ${groupOpen ? "is-open" : ""}`}
                      aria-hidden="true"
                      title={groupOpen ? "Tutup grup tugas" : "Buka grup tugas"}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </div>

                  {groupOpen && (
                    <div className="pm-group-body">
                      {group.tasks.map((t, idx) => {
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
                                    <strong>{t.stepTitle || role?.name || t.roleId.toUpperCase()}</strong>
                                    <span className={`srv-badge srv-st-${t.status}`}>
                                      {t.status === "waiting_input" ? "✋ butuh jawaban" : t.status}
                                    </span>
                                  </div>
                                  <div className="cmd-sub">
                                    {role?.name ?? t.roleId.toUpperCase()} &bull; {formatDuration(t.startedAt, t.finishedAt)} &bull; {t.effort}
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
                                {(t.status === "failed" || t.status === "cancelled") && (
                                  <>
                                    {t.conversationId && (
                                      <button
                                        type="button"
                                        className="btn-ghost-xs"
                                        title="Lanjutkan sesi terakhir tanpa mengulang dari awal"
                                        disabled={replyingTaskId === t.taskId}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          submitReply(t.taskId, "Lanjutkan dari langkah terakhir dan tuliskan laporan akhirnya.");
                                        }}
                                      >
                                        ▶ Lanjutkan
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="btn-ghost-xs"
                                      title="Jalankan ulang tugas ini dari awal"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRetryTask(t);
                                      }}
                                    >
                                      ↻ Ulangi
                                    </button>
                                  </>
                                )}
                                <span
                                  className={`expand-toggle-btn ${isOpen ? "is-open" : ""}`}
                                  aria-hidden="true"
                                  title={isOpen ? "Tutup detail" : "Buka detail"}
                                >
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="6 9 12 15 18 9" />
                                  </svg>
                                </span>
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
                              <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
                                {/* Stage 2: Routing Decision */}
                                {t.routingReason && (
                                  <div className="routing-reason-box">
                                    <strong>Analisis Assign:</strong> {t.routingReason}
                                  </div>
                                )}

                                {/* Stage 3: Live Execution Logs */}
                                {t.logs && t.logs.length > 0 && (
                                  <div className="exec-log-box">
                                    <div className="exec-log-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                      <span>LOG EKSEKUSI ({t.logs.length})</span>
                                      <button
                                        type="button"
                                        className="btn-ghost-xs"
                                        onClick={() => {
                                          const text = (t.logs ?? [])
                                            .map((l) => `[${l.ts.slice(11, 19)}] [${l.kind.toUpperCase()}] ${l.text}`)
                                            .join("\n");
                                          navigator.clipboard?.writeText(text).catch(() => {});
                                          setCopiedLogId(t.taskId);
                                          window.setTimeout(() => setCopiedLogId((c) => (c === t.taskId ? null : c)), 1500);
                                        }}
                                      >
                                        {copiedLogId === t.taskId ? "✓ Copied" : "Copy Log"}
                                      </button>
                                    </div>
                                    <div className="exec-log-lines">
                                      {t.logs.map((entry, li) => (
                                        <div key={li} className={`exec-log-line log-${entry.kind}`}>
                                          <span className="log-ts">{entry.ts.slice(11, 19)}</span>
                                          <span className="log-tag">{entry.kind.toUpperCase()}</span>
                                          <span className="log-txt">{entry.text}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Stage 4: Clear Formatted Output */}
                                {t.outputLog ? (
                                  <FormattedOutput
                                    text={t.outputLog}
                                    title={`Langkah #${idx + 1} — ${t.stepTitle || role?.name || t.roleId.toUpperCase()}`}
                                  />
                                ) : t.status === "running" ? (
                                  <div className="running-indicator">Menunggu jawaban akhir dari {role?.name ?? t.roleId.toUpperCase()}...</div>
                                ) : t.errorMessage ? (
                                  <p className="feedback feedback-err">{t.errorMessage}</p>
                                ) : (
                                  <p className="cmd-sub">{t.summary || "Selesai."}</p>
                                )}

                                {/* Human-in-the-Loop Reply Box */}
                                {t.status === "waiting_input" && (
                                  <div className="reply-box reply-box-urgent">
                                    <div className="reply-box-head">
                                      <strong>✋ {role?.name ?? t.roleId.toUpperCase()} menunggu jawabanmu</strong>
                                      {t.pendingNextSteps && t.pendingNextSteps > 0 ? (
                                        <span className="paused-pill">⏸ {t.pendingNextSteps} langkah berikutnya dijeda</span>
                                      ) : null}
                                    </div>
                                    {t.quickReplies && t.quickReplies.length > 0 && (
                                      <div className="quick-reply-row">
                                        {t.quickReplies.map((qr) => (
                                          <button
                                            key={qr}
                                            type="button"
                                            className="quick-reply-chip"
                                            disabled={replyingTaskId === t.taskId}
                                            onClick={() => submitReply(t.taskId, qr)}
                                          >
                                            {qr}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                    <form
                                      className="reply-form"
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        submitReply(t.taskId, replyDrafts[t.taskId] ?? "");
                                      }}
                                    >
                                      <input
                                        type="text"
                                        value={replyDrafts[t.taskId] ?? ""}
                                        onChange={(e) => setReplyDrafts((p) => ({ ...p, [t.taskId]: e.target.value }))}
                                        placeholder={`Ketik jawaban untuk ${role?.name ?? t.roleId.toUpperCase()}...`}
                                      />
                                      <button
                                        type="submit"
                                        className="btn-primary"
                                        disabled={replyingTaskId === t.taskId || !(replyDrafts[t.taskId] ?? "").trim()}
                                      >
                                        {replyingTaskId === t.taskId ? "..." : "Balas ↵"}
                                      </button>
                                    </form>
                                  </div>
                                )}

                                {t.status === "completed" && (
                                  <div className="followup-area">
                                    {openFollowUpId === t.taskId ? (
                                      <form
                                        className="reply-form"
                                        onSubmit={(e) => {
                                          e.preventDefault();
                                          submitReply(t.taskId, replyDrafts[t.taskId] ?? "");
                                        }}
                                      >
                                        <input
                                          type="text"
                                          value={replyDrafts[t.taskId] ?? ""}
                                          onChange={(e) => setReplyDrafts((p) => ({ ...p, [t.taskId]: e.target.value }))}
                                          placeholder={`Lanjutkan chat dengan ${role?.name ?? t.roleId.toUpperCase()}...`}
                                          autoFocus
                                        />
                                        <button
                                          type="submit"
                                          className="btn-primary"
                                          disabled={replyingTaskId === t.taskId || !(replyDrafts[t.taskId] ?? "").trim()}
                                        >
                                          {replyingTaskId === t.taskId ? "..." : "Kirim ↵"}
                                        </button>
                                      </form>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn-ghost-xs"
                                        onClick={() => setOpenFollowUpId(t.taskId)}
                                      >
                                        💬 Lanjutkan Chat dengan {role?.name ?? t.roleId.toUpperCase()}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )
        )}

        {tab === "log" && (
          <div className="feed-list">
            {taskGroups.length === 0 && events.length === 0 ? (
              <p className="empty-state">Belum ada log chat atau aktivitas realtime.</p>
            ) : (
              <>
                {taskGroups.map((group) => {
                  const feedOpen = (expandedFeedGroupId ?? activeOrLatestGroupId) === group.groupId;
                  const entries = group.tasks.flatMap((t) => {
                    const roleTag = t.roleId.toUpperCase();
                    const list: Array<{ key: string; ts: string; role: string; kind: string; text: string }> = [
                      {
                        key: `${t.taskId}-prompt`,
                        ts: t.startedAt.slice(11, 19),
                        role: "USER → " + roleTag,
                        kind: "route",
                        text: t.prompt
                      }
                    ];
                    (t.logs ?? []).forEach((l, li) => {
                      list.push({
                        key: `${t.taskId}-log-${li}`,
                        ts: l.ts.slice(11, 19),
                        role: roleTag,
                        kind: l.kind,
                        text: l.text
                      });
                    });
                    if (t.summary && t.status !== "running") {
                      list.push({
                        key: `${t.taskId}-summary`,
                        ts: (t.finishedAt || t.startedAt).slice(11, 19),
                        role: roleTag,
                        kind: t.status === "failed" ? "error" : "info",
                        text: `Ringkasan: ${t.summary}`
                      });
                    }
                    return list;
                  });
                  return (
                    <div key={`feed-${group.groupId}`} className={`pm-group-card pm-group-${group.status}`}>
                      <div
                        className="pm-group-head"
                        onClick={() => setExpandedFeedGroupId(feedOpen ? "" : group.groupId)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") setExpandedFeedGroupId(feedOpen ? "" : group.groupId);
                        }}
                      >
                        <div className="pm-group-left">
                          <span className="pm-folder-icon" aria-hidden="true">📁</span>
                          <div className="pm-group-meta">
                            <div className="pm-group-title-row">
                              <strong className="pm-group-title">{group.title}</strong>
                              <span className={`srv-badge srv-st-${group.status}`}>
                                {group.status === "waiting_input" ? "✋ butuh jawaban" : group.status}
                              </span>
                            </div>
                            <div className="cmd-sub">{entries.length} log chat &amp; aktivitas</div>
                          </div>
                        </div>
                        <span className={`expand-toggle-btn ${feedOpen ? "is-open" : ""}`} aria-hidden="true">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="6 9 12 15 18 9" />
                          </svg>
                        </span>
                      </div>
                      {feedOpen && (
                        <div className="pm-group-body">
                          <div className="exec-log-lines" style={{ maxHeight: 340 }}>
                            {entries.map((entry) => (
                              <div key={entry.key} className={`exec-log-line log-${entry.kind}`}>
                                <span className="log-ts">{entry.ts}</span>
                                <span className="log-tag">{entry.role}</span>
                                <span className="log-txt">{entry.text}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {events.filter((e) => !e.taskId).length > 0 && (
                  <div className="pm-group-card">
                    <div
                      className="pm-group-head"
                      onClick={() => setExpandedFeedGroupId(expandedFeedGroupId === "__observer__" ? "" : "__observer__")}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="pm-group-left">
                        <span className="pm-folder-icon" aria-hidden="true">🖥</span>
                        <div className="pm-group-meta">
                          <strong className="pm-group-title">Aktivitas Terminal / Observer</strong>
                          <div className="cmd-sub">{events.filter((e) => !e.taskId).length} event CLI</div>
                        </div>
                      </div>
                      <span
                        className={`expand-toggle-btn ${expandedFeedGroupId === "__observer__" ? "is-open" : ""}`}
                        aria-hidden="true"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </span>
                    </div>
                    {expandedFeedGroupId === "__observer__" && (
                      <div className="pm-group-body">
                        {events
                          .filter((e) => !e.taskId)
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
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </>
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
