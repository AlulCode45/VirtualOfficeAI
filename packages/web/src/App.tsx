import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_OFFICE_SETTINGS,
  type AgentRuntimeState,
  type EffortLevel,
  type OfficeEvent,
  type OfficeSettings,
  type OfficeSnapshot,
  type RoleProfile,
  type TaskRun,
  type WsMessage
} from "@vo/shared";
import { OfficeCanvas } from "./canvas/OfficeCanvas";
import { getStateMeta } from "./canvas/pixelSprites";
import type { LightingMode } from "./canvas/pixelOfficeBg";
import type { OfficeTheme } from "./canvas/officeAtmosphere";
import { soundEngine, type LocalAudioTrack } from "./audio/soundEngine";
import { HireRoleModal } from "./components/RoleModals";
import { GuideModal } from "./components/GuideModal";
import { SettingsModal } from "./components/SettingsModal";
import { WorkTimelinePanel } from "./components/WorkTimelinePanel";

export const App: React.FC = () => {
  const [workspaceName, setWorkspaceName] = useState<string>("VirtualOfficeAI");
  const [roles, setRoles] = useState<RoleProfile[]>([]);
  const [agents, setAgents] = useState<AgentRuntimeState[]>([]);
  const [events, setEvents] = useState<OfficeEvent[]>([]);
  const [tasks, setTasks] = useState<TaskRun[]>([]);

  // Unified UX: 1 target mode ("auto" = smart analyze & assign, or specific roleId)
  const [targetMode, setTargetMode] = useState<string>("auto");
  const [showTimeline, setShowTimeline] = useState<boolean>(false);
  const [showAudio, setShowAudio] = useState(false);
  const [showHire, setShowHire] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<OfficeSettings>({ ...DEFAULT_OFFICE_SETTINGS });
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [skillDraft, setSkillDraft] = useState("");
  const [skillSaving, setSkillSaving] = useState(false);

  // Audio & Atmosphere (persisted in localStorage)
  const [musicOn, setMusicOn] = useState(false);
  const [sfxOn, setSfxOn] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem("vo_sfx_on");
      return v === null ? true : v === "true";
    } catch {
      return true;
    }
  });
  const [volume, setVolume] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem("vo_volume"));
      return Number.isFinite(v) && v >= 0 && v <= 0.8 ? v : 0.28;
    } catch {
      return 0.28;
    }
  });
  const [audioSource, setAudioSource] = useState("synth");
  const [localTracks, setLocalTracks] = useState<LocalAudioTrack[]>([]);
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lightingMode, setLightingMode] = useState<LightingMode>(() => {
    try {
      return localStorage.getItem("vo_lighting") === "night" ? "night" : "day";
    } catch {
      return "day";
    }
  });
  const [officeTheme, setOfficeTheme] = useState<OfficeTheme>(() => {
    try {
      const t = localStorage.getItem("vo_theme");
      return t === "cyber" || t === "matcha" || t === "oak" ? t : "oak";
    } catch {
      return "oak";
    }
  });
  const [followRoleId, setFollowRoleId] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraResetSeq, setCameraResetSeq] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Spotlight Command Bar state
  const [prompt, setPrompt] = useState("");
  const [effort, setEffort] = useState<EffortLevel>("low");
  const [sending, setSending] = useState(false);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);
  const reconnectTimer = useRef<number | null>(null);

  const triggerToast = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((cur) => (cur === text ? null : cur)), 2600);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        cmdInputRef.current?.focus();
        return;
      }
      if (e.key === "Escape") {
        setShowAudio(false);
        setShowHire(false);
        setShowGuide(false);
        setShowSettings(false);
        setEditingRoleId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    fetch("/api/v1/audio/tracks")
      .then((r) => (r.ok ? r.json() : { tracks: [] }))
      .then((data: { tracks?: LocalAudioTrack[] }) => {
        if (Array.isArray(data.tracks)) setLocalTracks(data.tracks);
      })
      .catch(() => {});
    return () => soundEngine.stopMusic();
  }, []);

  useEffect(() => {
    soundEngine.setMode(lightingMode);
    try { localStorage.setItem("vo_lighting", lightingMode); } catch {}
  }, [lightingMode]);

  useEffect(() => {
    try { localStorage.setItem("vo_theme", officeTheme); } catch {}
  }, [officeTheme]);

  useEffect(() => {
    soundEngine.setSfxEnabled(sfxOn);
    try { localStorage.setItem("vo_sfx_on", String(sfxOn)); } catch {}
  }, [sfxOn]);

  useEffect(() => {
    soundEngine.setVolume(volume);
    try { localStorage.setItem("vo_volume", String(volume)); } catch {}
  }, [volume]);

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
            if (snap.workspaceName) setWorkspaceName(snap.workspaceName);
            setRoles(snap.roles);
            setAgents(snap.agents);
            setEvents(snap.recentEvents);
            setTasks(snap.tasks);
            if (snap.settings) {
              setSettings(snap.settings);
              setEffort(snap.settings.defaultEffort);
            }
          } else if (msg.type === "settings_updated") {
            setSettings(msg.data);
            setEffort(msg.data.defaultEffort);
          } else if (msg.type === "event") {
            setEvents((prev) => [...prev.slice(-119), msg.data]);
            if (msg.data.payload.mappedState === "talking") soundEngine.playHandoff();
            else if (msg.data.payload.mappedState === "done") soundEngine.playDone();
            else if (msg.data.payload.mappedState === "error") soundEngine.playError();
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
              if (idx === -1) return [...prev, msg.data].slice(-50);
              const copy = prev.slice();
              copy[idx] = msg.data;
              return copy;
            });
          } else if (msg.type === "roles_updated") {
            setRoles(msg.data);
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

  const activeCount = useMemo(() => agents.filter((a) => a.state !== "idle").length, [agents]);
  const runningTaskCount = useMemo(() => tasks.filter((t) => t.status === "running").length, [tasks]);
  const waitingTasks = useMemo(() => tasks.filter((t) => t.status === "waiting_input"), [tasks]);
  const taskCounts = useMemo(
    () => ({
      queued: tasks.filter((t) => t.status === "queued").length,
      running: runningTaskCount,
      completed: tasks.filter((t) => t.status === "completed").length
    }),
    [tasks, runningTaskCount]
  );

  const openRoleTrainer = (roleId: string) => {
    setEditingRoleId(roleId);
    fetch(`/api/v1/roles/${encodeURIComponent(roleId)}/skill`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.skillMarkdown === "string") setSkillDraft(data.skillMarkdown);
      })
      .catch(() => {});
  };

  const handleSaveSkill = async () => {
    if (!editingRoleId) return;
    setSkillSaving(true);
    try {
      const res = await fetch(`/api/v1/roles/${encodeURIComponent(editingRoleId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skillMarkdown: skillDraft })
      });
      if (res.ok) {
        triggerToast(`SOP ${editingRoleId.toUpperCase()} tersimpan!`);
        setEditingRoleId(null);
      }
    } finally {
      setSkillSaving(false);
    }
  };

  const handleCommandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      if (targetMode === "auto") {
        // Stage 1->2->3->4: Smart analyze prompt -> assign exact right role(s) -> execute with live logs -> output
        const res = await fetch("/api/v1/dispatch/smart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: text, effort })
        });
        const data = (await res.json()) as { routingReason?: string; error?: string };
        if (res.ok) {
          setPrompt("");
          setShowTimeline(true);
          triggerToast(data.routingReason || "Tugas dianalisis & dijalankan!");
        } else {
          triggerToast(data.error || "Gagal menjalankan perintah");
        }
      } else {
        const res = await fetch("/api/v1/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientRequestId: crypto.randomUUID(),
            roleId: targetMode,
            prompt: text,
            effort
          })
        });
        if (res.ok) {
          setPrompt("");
          setShowTimeline(true);
          triggerToast(`Tugas dikirim ke ${targetMode.toUpperCase()}`);
        }
      }
    } catch {
      triggerToast("Bridge Server tidak dapat dihubungi");
    } finally {
      setSending(false);
    }
  };

  const handleCancelTask = async (taskId: string) => {
    await fetch(`/api/v1/tasks/${taskId}/cancel`, { method: "POST" });
  };

  const handleReplyTask = async (taskId: string, reply: string) => {
    const res = await fetch(`/api/v1/tasks/${encodeURIComponent(taskId)}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply })
    });
    if (res.ok) {
      triggerToast("Jawaban dikirim — melanjutkan sesi agent!");
    } else {
      triggerToast("Gagal mengirim jawaban ke agent");
    }
  };

  const handleRetryTask = async (task: TaskRun) => {
    const res = await fetch("/api/v1/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientRequestId: crypto.randomUUID(),
        roleId: task.roleId,
        prompt: task.prompt,
        effort: task.effort,
        extraDirs: task.extraDirs
      })
    });
    if (res.ok) {
      triggerToast(`Mengulangi tugas ${task.roleId.toUpperCase()}...`);
    } else {
      triggerToast("Gagal mengulangi tugas");
    }
  };

  const handleSimulate = async () => {
    await fetch("/api/v1/simulate", { method: "POST" });
  };

  const cycleTheme = () => {
    setOfficeTheme((t) => (t === "oak" ? "cyber" : t === "cyber" ? "matcha" : "oak"));
  };

  return (
    <div className={`fullscreen-stage theme-${lightingMode}`}>
      {/* Fullscreen Interactive Pixel Office */}
      <OfficeCanvas
        roles={roles}
        agents={agents}
        taskCounts={taskCounts}
        selectedRoleId={targetMode === "auto" ? null : targetMode}
        followRoleId={followRoleId}
        serverRackOpen={showTimeline}
        reducedMotion={reducedMotion}
        lightingMode={lightingMode}
        officeTheme={officeTheme}
        cameraResetSeq={cameraResetSeq}
        onSelectRole={(id) => {
          if (id) {
            setTargetMode(id);
            setShowTimeline(true);
          }
        }}
        onClickServerRack={() => setShowTimeline((v) => !v)}
        onPetCat={() => {
          soundEngine.playHandoff();
          triggerToast("Mochi purrs! ♥");
        }}
        onCameraActiveChange={(active) => {
          setCameraActive(active);
          if (active && followRoleId) setFollowRoleId(null);
        }}
      />

      {/* HUD Top-Left: Workspace, Live Status & Active Model */}
      <div className="hud-top-left">
        <div className="hud-pill">
          <span className={`live-dot dot-${wsStatus}`} />
          <span className="hud-title">{workspaceName}</span>
          <span className="hud-divider" />
          <span className="hud-stat">{activeCount} Active</span>
          <span className="hud-divider" />
          <button
            type="button"
            className="hud-model-btn"
            onClick={() => setShowSettings(true)}
            title="Klik untuk ganti model AI"
          >
            {settings.defaultModel === "default" ? "Model: CLI Default" : settings.defaultModel}
          </button>
        </div>
      </div>

      {toast && <div className="hud-toast">{toast}</div>}

      {(cameraActive || followRoleId) && (
        <button
          type="button"
          className="hud-reset-cam"
          onClick={() => {
            setFollowRoleId(null);
            setCameraResetSeq((n) => n + 1);
          }}
        >
          Reset Cam {followRoleId ? `(${followRoleId.toUpperCase()})` : ""}
        </button>
      )}

      {/* HUD Top-Right: Clean Compact Action Orbs */}
      <div className="hud-top-right">
        <button type="button" className="hud-orb orb-play" onClick={handleSimulate} title="Simulasi 0 Token">
          <span className="orb-icon">&#9654;</span>
          <span className="orb-label">Demo</span>
        </button>
        <button type="button" className="hud-orb" onClick={cycleTheme} title="Ganti Tema Interior">
          <span className="orb-icon">&#9672;</span>
          <span className="orb-label">{officeTheme === "oak" ? "Oak" : officeTheme === "cyber" ? "Cyber" : "Matcha"}</span>
        </button>
        <button
          type="button"
          className="hud-orb"
          onClick={() => setLightingMode((m) => (m === "day" ? "night" : "day"))}
          title="Mode Siang / Malam"
        >
          <span className="orb-icon">{lightingMode === "day" ? "☀" : "☾"}</span>
        </button>
        <button
          type="button"
          className={`hud-orb ${musicOn || showAudio ? "orb-active" : ""}`}
          onClick={() => setShowAudio((v) => !v)}
          title="Backsound Lo-Fi & SFX"
        >
          <span className="orb-icon">&#9834;</span>
        </button>
        <button
          type="button"
          className={`hud-orb ${showTimeline ? "orb-active" : ""}`}
          onClick={() => setShowTimeline((v) => !v)}
          title="Buka Urutan Kerja & Output"
        >
          <span className="orb-icon">&#9776;</span>
          <span className="orb-label">Timeline</span>
          {runningTaskCount > 0 && <span className="orb-count">{runningTaskCount}</span>}
        </button>
        <button
          type="button"
          className={`hud-orb ${showSettings ? "orb-active" : ""}`}
          onClick={() => setShowSettings((v) => !v)}
          title="Pengaturan Model, AI Router & Workspace"
        >
          <span className="orb-icon">&#9881;</span>
          <span className="orb-label">Settings</span>
        </button>
        <button
          type="button"
          className={`hud-orb ${showGuide ? "orb-active" : ""}`}
          onClick={() => setShowGuide((v) => !v)}
          title="Panduan Penggunaan"
        >
          <span className="orb-icon">?</span>
        </button>
      </div>

      {/* Unified Right Slide-Over: Ordered Work Timeline & Rich Output */}
      {showTimeline && (
        <WorkTimelinePanel
          workspaceName={workspaceName}
          roles={roles}
          agents={agents}
          tasks={tasks}
          events={events}
          onCancelTask={handleCancelTask}
          onReplyTask={handleReplyTask}
          onRetryTask={handleRetryTask}
          onClose={() => setShowTimeline(false)}
          onReplayStarted={(m) => {
            setShowTimeline(false);
            triggerToast(m);
          }}
        />
      )}

      {/* Floating Audio Popover */}
      {showAudio && (
        <div className="floating-audio-popover" role="dialog" aria-label="Pengaturan Audio">
          <div className="popover-head">
            <strong>Office Audio &amp; Lo-Fi</strong>
            <button type="button" className="icon-close" onClick={() => setShowAudio(false)}>&times;</button>
          </div>
          <div className="audio-controls">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                if (musicOn) {
                  soundEngine.stopMusic();
                  setMusicOn(false);
                } else {
                  soundEngine.startMusic();
                  setMusicOn(true);
                }
              }}
            >
              {musicOn ? "Pause Backsound" : "Play Lo-Fi Backsound"}
            </button>
            <label className="audio-row">
              <span>Volume ({Math.round(volume * 100)}%)</span>
              <input type="range" min={0} max={0.8} step={0.02} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
            </label>
            <label className="audio-check">
              <input type="checkbox" checked={sfxOn} onChange={(e) => setSfxOn(e.target.checked)} />
              <span>Micro SFX (Handoff, Done, Error)</span>
            </label>
            <label className="audio-check">
              <input type="checkbox" checked={reducedMotion} onChange={(e) => setReducedMotion(e.target.checked)} />
              <span>Reduced Motion</span>
            </label>
            <label className="audio-row">
              <span>Sumber Musik</span>
              <select
                value={audioSource}
                onChange={(e) => {
                  setAudioSource(e.target.value);
                  soundEngine.setSource(e.target.value);
                }}
              >
                <option value="synth">Built-in Lo-Fi Synth (Siang/Malam)</option>
                {localTracks.map((tr) => (
                  <option key={tr.url} value={tr.url}>Local: {tr.name}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Quick SOP Trainer Modal */}
      {editingRoleId && (
        <div className="modal-backdrop" onClick={() => setEditingRoleId(null)}>
          <div
            className="settings-modal"
            style={{ width: "min(520px, calc(100vw - 32px))" }}
            role="dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="popover-head">
              <strong>Train SOP — {editingRoleId.toUpperCase()}</strong>
              <button type="button" className="icon-close" onClick={() => setEditingRoleId(null)}>&times;</button>
            </div>
            <textarea
              rows={8}
              value={skillDraft}
              onChange={(e) => setSkillDraft(e.target.value)}
              style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}
            />
            <div className="form-footer">
              <span className="cmd-sub">Disimpan ke .agents/skills/vo-role-{editingRoleId}/SKILL.md</span>
              <button type="button" className="btn-primary" disabled={skillSaving} onClick={handleSaveSkill}>
                {skillSaving ? "Menyimpan..." : "Simpan SOP"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showHire && (
        <div className="modal-backdrop" onClick={() => setShowHire(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <HireRoleModal
              onClose={() => setShowHire(false)}
              onHired={(role) => {
                setTargetMode(role.roleId);
                triggerToast(`Role ${role.name} bergabung!`);
              }}
            />
          </div>
        </div>
      )}

      {showGuide && (
        <div className="modal-backdrop" onClick={() => setShowGuide(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <GuideModal onClose={() => setShowGuide(false)} />
          </div>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          roles={roles}
          onClose={() => setShowSettings(false)}
          onSaved={(next) => {
            setSettings(next);
            setEffort(next.defaultEffort);
            triggerToast(`Pengaturan disimpan (Model: ${next.defaultModel})`);
          }}
          onRoleUpdated={() => {
            triggerToast("Model per-role berhasil diperbarui!");
          }}
          onRoleDeleted={(roleId) => {
            if (targetMode === roleId) setTargetMode("auto");
            if (followRoleId === roleId) setFollowRoleId(null);
            triggerToast(`Role ${roleId.toUpperCase()} telah dihapus.`);
          }}
        />
      )}

      {/* Floating Alert Banner when any agent is waiting for user answer */}
      {waitingTasks.length > 0 && !showTimeline && (
        <button
          type="button"
          className="waiting-banner"
          onClick={() => setShowTimeline(true)}
        >
          <span>
            ✋ <strong>{waitingTasks[0].roleId.toUpperCase()}</strong> menunggu jawabanmu
            {waitingTasks[0].pendingQuestion ? `: "${waitingTasks[0].pendingQuestion.slice(0, 68)}"` : ""}
          </span>
          <span className="waiting-banner-cta">Balas &rarr;</span>
        </button>
      )}

      {/* Bottom Spotlight Command Bar (As easy as agy CLI!) */}
      <div className="spotlight-command-bar">
        <div className="cmd-target-row">
          <button
            type="button"
            className={`target-chip ${targetMode === "auto" ? "active" : ""}`}
            onClick={() => setTargetMode("auto")}
            title="AI Router menganalisis prompt -> assign ke role paling tepat -> tampilkan live log & output"
          >
            &#129504; AI Auto-Assign
          </button>
          {roles.map((r) => {
            const ag = agents.find((a) => a.roleId === r.roleId);
            const meta = getStateMeta(ag?.state ?? "idle");
            const active = targetMode === r.roleId;
            return (
              <button
                key={r.roleId}
                type="button"
                className={`target-chip ${active ? "active" : ""}`}
                onClick={() => setTargetMode(r.roleId)}
                title={`${r.name} (${meta.label})`}
              >
                <span className="chip-dot" style={{ background: r.avatarTheme.shirt }} />
                {r.name}
              </button>
            );
          })}
          {targetMode !== "auto" && (
            <>
              <button type="button" className="target-chip chip-util" onClick={() => openRoleTrainer(targetMode)}>
                Edit SOP
              </button>
              <button
                type="button"
                className={`target-chip chip-util ${followRoleId === targetMode ? "active" : ""}`}
                onClick={() => setFollowRoleId((cur) => (cur === targetMode ? null : targetMode))}
              >
                Follow
              </button>
              {(() => {
                const sel = roles.find((r) => r.roleId === targetMode);
                if (!sel || sel.isDefault) return null;
                return (
                  <button
                    type="button"
                    className="target-chip chip-danger"
                    title={`Hapus custom role ${sel.name}`}
                    onClick={async () => {
                      if (!window.confirm(`Hapus role "${sel.name}" (${sel.roleId}) dan SKILL.md-nya?`)) return;
                      const res = await fetch(`/api/v1/roles/${encodeURIComponent(sel.roleId)}`, { method: "DELETE" });
                      if (res.ok) {
                        setTargetMode("auto");
                        if (followRoleId === sel.roleId) setFollowRoleId(null);
                        triggerToast(`Role ${sel.name} dihapus.`);
                      }
                    }}
                  >
                    Hapus Role
                  </button>
                );
              })()}
            </>
          )}
          <button type="button" className="target-chip chip-util" onClick={() => setShowHire(true)}>
            + Hire
          </button>
        </div>

        <form className="cmd-input-row" onSubmit={handleCommandSubmit}>
          <input
            ref={cmdInputRef}
            type="text"
            className="cmd-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              wsStatus === "disconnected"
                ? "Bridge Server terputus — mencoba menyambung ulang..."
                : targetMode === "auto"
                  ? `⌘K Ketik perintah (mis. "Analisa project /Project/...") — AI otomatis assign role...`
                  : `⌘K Ketik perintah langsung ke ${targetMode.toUpperCase()}...`
            }
          />
          <select
            aria-label="Effort"
            className="cmd-effort"
            value={effort}
            onChange={(e) => setEffort(e.target.value as EffortLevel)}
          >
            <option value="low">Low</option>
            <option value="medium">Med</option>
            <option value="high">High</option>
          </select>
          <button
            type="submit"
            className="btn-primary cmd-send"
            disabled={sending || !prompt.trim() || wsStatus === "disconnected"}
            title={wsStatus === "disconnected" ? "Bridge Server offline" : "Kirim perintah"}
          >
            {sending ? "..." : wsStatus === "disconnected" ? "Offline" : "Kirim ↵"}
          </button>
        </form>
      </div>
    </div>
  );
};
