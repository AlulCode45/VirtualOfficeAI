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
import type { OfficeTheme } from "./canvas/officeAtmosphere";
import { soundEngine, type LocalAudioTrack } from "./audio/soundEngine";
import { HireRoleModal, MissionModal } from "./components/RoleModals";
import { FormattedOutput } from "./components/FormattedOutput";
import { GuideModal } from "./components/GuideModal";

const ROLE_ICON: Record<string, string> = {
  owner: "OW",
  pm: "PM",
  frontend: "FE",
  backend: "BE",
  qa: "QA"
};

export const App: React.FC = () => {
  const [roles, setRoles] = useState<RoleProfile[]>([]);
  const [agents, setAgents] = useState<AgentRuntimeState[]>([]);
  const [events, setEvents] = useState<OfficeEvent[]>([]);
  const [tasks, setTasks] = useState<TaskRun[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [showFeed, setShowFeed] = useState(false);
  const [showServerRack, setShowServerRack] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [showHire, setShowHire] = useState(false);
  const [showMission, setShowMission] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [cardTab, setCardTab] = useState<"task" | "train">("task");
  const [skillDraft, setSkillDraft] = useState("");
  const [skillSaving, setSkillSaving] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [sfxOn, setSfxOn] = useState(true);
  const [volume, setVolume] = useState(0.28);
  const [audioSource, setAudioSource] = useState("synth");
  const [localTracks, setLocalTracks] = useState<LocalAudioTrack[]>([]);
  const [taskFilter, setTaskFilter] = useState<"all" | "running" | "completed" | "failed" | "cancelled">("all");
  const [serverTab, setServerTab] = useState<"live" | "replay">("live");
  const [replayDays, setReplayDays] = useState<Array<{ date: string; count: number }>>([]);
  const [replayDate, setReplayDate] = useState<string>("");
  const [replaySpeed, setReplaySpeed] = useState<number>(2);
  const [replayEvents, setReplayEvents] = useState<OfficeEvent[]>([]);
  const [replayIdx, setReplayIdx] = useState<number>(0);
  const [, setClockTick] = useState(0);
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lightingMode, setLightingMode] = useState<LightingMode>("day");
  const [officeTheme, setOfficeTheme] = useState<OfficeTheme>("oak");
  const [followRoleId, setFollowRoleId] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraResetSeq, setCameraResetSeq] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Floating command card state
  const [prompt, setPrompt] = useState("");
  const [effort, setEffort] = useState<EffortLevel>("low");
  const [dispatching, setDispatching] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const reconnectTimer = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedRoleId(null);
        setShowFeed(false);
        setShowServerRack(false);
        setShowAudio(false);
        setShowHire(false);
        setShowMission(false);
        setShowGuide(false);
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
  }, [lightingMode]);

  useEffect(() => {
    soundEngine.setSfxEnabled(sfxOn);
  }, [sfxOn]);

  useEffect(() => {
    soundEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (!showServerRack) return;
    const timer = window.setInterval(() => setClockTick((n) => n + 1), 1000);
    fetch("/api/v1/replay/days")
      .then((r) => (r.ok ? r.json() : { days: [] }))
      .then((data: { days?: Array<{ date: string; count: number }> }) => {
        const list = data.days ?? [];
        setReplayDays(list);
        if (list.length > 0 && !replayDate) {
          setReplayDate(list[0].date);
        }
      })
      .catch(() => {});
    return () => clearInterval(timer);
  }, [showServerRack]);

  useEffect(() => {
    if (!showServerRack || serverTab !== "replay" || !replayDate) return;
    fetch(`/api/v1/replay/events?date=${encodeURIComponent(replayDate)}`)
      .then((r) => (r.ok ? r.json() : { events: [] }))
      .then((data: { events?: OfficeEvent[] }) => {
        const evs = data.events ?? [];
        setReplayEvents(evs);
        setReplayIdx(Math.max(0, evs.length - 1));
      })
      .catch(() => {});
  }, [showServerRack, serverTab, replayDate]);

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
            if (msg.data.payload.mappedState === "talking") {
              soundEngine.playHandoff();
            } else if (msg.data.payload.mappedState === "done") {
              soundEngine.playDone();
            } else if (msg.data.payload.mappedState === "error") {
              soundEngine.playError();
            }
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

  const selectedRole = useMemo(
    () => (selectedRoleId ? roles.find((r) => r.roleId === selectedRoleId) ?? null : null),
    [roles, selectedRoleId]
  );

  const selectedAgent = useMemo(
    () => (selectedRole ? agents.find((a) => a.roleId === selectedRole.roleId) ?? null : null),
    [agents, selectedRole]
  );

  const selectedRoleTasks = useMemo(
    () => (selectedRole ? tasks.filter((t) => t.roleId === selectedRole.roleId).slice(0, 3) : []),
    [tasks, selectedRole]
  );

  const activeCount = useMemo(
    () => agents.filter((a) => a.state !== "idle").length,
    [agents]
  );

  const runningTaskCount = useMemo(
    () => tasks.filter((t) => t.status === "running").length,
    [tasks]
  );

  const taskCounts = useMemo(
    () => ({
      queued: tasks.filter((t) => t.status === "queued").length,
      running: runningTaskCount,
      completed: tasks.filter((t) => t.status === "completed").length
    }),
    [tasks, runningTaskCount]
  );

  const cycleTheme = () => {
    setOfficeTheme((t) => (t === "oak" ? "cyber" : t === "cyber" ? "matcha" : "oak"));
  };

  const triggerToast = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((cur) => (cur === text ? null : cur)), 2000);
  };

  const totalTrackedTokens = useMemo(
    () => tasks.reduce((sum, t) => sum + (Number(t.totalTokens) || 0), 0),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const sorted = tasks.slice().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    return taskFilter === "all" ? sorted : sorted.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  const formatDuration = (startIso: string, endIso: string | null) => {
    const start = Date.parse(startIso);
    const end = endIso ? Date.parse(endIso) : Date.now();
    if (Number.isNaN(start)) return "-";
    const sec = Math.max(0, Math.floor((end - start) / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  useEffect(() => {
    if (selectedRole) {
      setEffort(selectedRole.defaultEffort);
      setFeedback(null);
      setCardTab("task");
      fetch(`/api/v1/roles/${encodeURIComponent(selectedRole.roleId)}/skill`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && typeof data.skillMarkdown === "string") {
            setSkillDraft(data.skillMarkdown);
          }
        })
        .catch(() => {});
    }
  }, [selectedRole?.roleId]);

  const handleSaveSkill = async () => {
    if (!selectedRole) return;
    setSkillSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/roles/${encodeURIComponent(selectedRole.roleId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultEffort: effort,
          skillMarkdown: skillDraft
        })
      });
      if (!res.ok) {
        const d = await res.json();
        setFeedback({ kind: "err", text: d.error || "Gagal menyimpan SOP." });
      } else {
        setFeedback({ kind: "ok", text: `SOP ${selectedRole.name} tersimpan ke disk!` });
      }
    } catch {
      setFeedback({ kind: "err", text: "Bridge Server tidak dapat dihubungi." });
    } finally {
      setSkillSaving(false);
    }
  };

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
        setFeedback({ kind: "ok", text: `Tugas dikirim ke ${selectedRole.name}!` });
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
    await fetch("/api/v1/simulate", { method: "POST" });
  };

  return (
    <div className={`fullscreen-stage theme-${lightingMode}`}>
      {/* Fullscreen Interactive Pixel Office */}
      <OfficeCanvas
        roles={roles}
        agents={agents}
        taskCounts={taskCounts}
        selectedRoleId={selectedRoleId}
        followRoleId={followRoleId}
        serverRackOpen={showServerRack}
        reducedMotion={reducedMotion}
        lightingMode={lightingMode}
        officeTheme={officeTheme}
        cameraResetSeq={cameraResetSeq}
        onSelectRole={(id) => {
          setSelectedRoleId((prev) => (prev === id ? null : id));
          if (id) {
            setShowFeed(false);
            setShowServerRack(false);
          }
        }}
        onClickServerRack={() => {
          setShowServerRack((v) => !v);
          setSelectedRoleId(null);
          setShowFeed(false);
        }}
        onPetCat={() => {
          soundEngine.playHandoff();
          triggerToast("Mochi purrs! ♥");
        }}
        onCameraActiveChange={(active) => {
          setCameraActive(active);
          if (active && followRoleId) setFollowRoleId(null);
        }}
      />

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
          Reset Cam {followRoleId ? `(Following ${followRoleId.toUpperCase()})` : ""}
        </button>
      )}

      {/* HUD Top-Left: Minimal Floating Status Pill */}
      <div className="hud-top-left">
        <div className="hud-pill">
          <span className={`live-dot dot-${wsStatus}`} />
          <span className="hud-title">VIRTUAL OFFICE HQ</span>
          <span className="hud-divider" />
          <span className="hud-stat">{activeCount} Active</span>
        </div>
      </div>

      {/* HUD Top-Right: Floating Action Orbs (No Navbar!) */}
      <div className="hud-top-right">
        <button
          type="button"
          className="hud-orb orb-play"
          onClick={handleSimulate}
          title="Simulate Office Activity (0 Token)"
          aria-label="Simulate Office Activity"
        >
          <span className="orb-icon">&#9654;</span>
          <span className="orb-label">Demo</span>
        </button>

        <button
          type="button"
          className={`hud-orb ${showMission ? "orb-active" : ""}`}
          onClick={() => {
            setShowMission((v) => !v);
            setSelectedRoleId(null);
            setShowFeed(false);
            setShowServerRack(false);
            setShowAudio(false);
            setShowHire(false);
          }}
          title="Team Mission Pipeline (1 Goal -> PM -> Tim)"
          aria-label="Team Mission Pipeline"
        >
          <span className="orb-icon">&#9733;</span>
          <span className="orb-label">Mission</span>
        </button>

        <button
          type="button"
          className="hud-orb"
          onClick={cycleTheme}
          title="Ganti Tema Interior Kantor (Warm Oak / Cyberpunk / Matcha)"
          aria-label="Switch Office Theme"
        >
          <span className="orb-icon">&#9672;</span>
          <span className="orb-label">
            {officeTheme === "oak" ? "Oak" : officeTheme === "cyber" ? "Cyber" : "Matcha"}
          </span>
        </button>

        <button
          type="button"
          className="hud-orb"
          onClick={() => setLightingMode((m) => (m === "day" ? "night" : "day"))}
          title={lightingMode === "day" ? "Ganti ke Mode Malam" : "Ganti ke Mode Siang"}
          aria-label="Toggle Day or Night Mode"
        >
          <span className="orb-icon">{lightingMode === "day" ? "☀" : "☾"}</span>
          <span className="orb-label">{lightingMode === "day" ? "Siang" : "Malam"}</span>
        </button>

        <button
          type="button"
          className={`hud-orb ${musicOn || showAudio ? "orb-active" : ""}`}
          onClick={() => {
            setShowAudio((v) => !v);
            setShowFeed(false);
            setShowServerRack(false);
            setSelectedRoleId(null);
          }}
          title="Backsound Lo-Fi & Micro SFX"
          aria-label="Audio Controls"
        >
          <span className="orb-icon">&#9834;</span>
          <span className="orb-label">{musicOn ? "On" : "Music"}</span>
        </button>

        <button
          type="button"
          className={`hud-orb ${showServerRack ? "orb-active" : ""}`}
          onClick={() => {
            setShowServerRack((v) => !v);
            setSelectedRoleId(null);
            setShowFeed(false);
            setShowAudio(false);
          }}
          title="Buka Rak Server (Pantau Task Berjalan)"
          aria-label="Open Server Rack Monitor"
        >
          <span className="orb-icon">&#9776;</span>
          <span className="orb-label">Server</span>
          {runningTaskCount > 0 && <span className="orb-count">{runningTaskCount}</span>}
        </button>

        <button
          type="button"
          className={`hud-orb ${showFeed ? "orb-active" : ""}`}
          onClick={() => {
            setShowFeed((v) => !v);
            setSelectedRoleId(null);
          }}
          title="Live Activity Feed"
          aria-label="Toggle Live Activity Feed"
        >
          <span className="orb-icon">&#9889;</span>
          <span className="orb-label">Feed</span>
          {events.length > 0 && <span className="orb-count">{events.length}</span>}
        </button>

        <button
          type="button"
          className={`hud-orb ${reducedMotion ? "orb-active" : ""}`}
          onClick={() => setReducedMotion((v) => !v)}
          title="Toggle Reduced Motion"
          aria-label="Toggle Reduced Motion"
        >
          <span className="orb-icon">&#9208;</span>
        </button>

        <button
          type="button"
          className={`hud-orb ${showGuide ? "orb-active" : ""}`}
          onClick={() => {
            setShowGuide((v) => !v);
            setSelectedRoleId(null);
            setShowFeed(false);
            setShowServerRack(false);
            setShowAudio(false);
            setShowHire(false);
            setShowMission(false);
          }}
          title="Panduan & Dokumentasi Penggunaan"
          aria-label="Open User Guide"
        >
          <span className="orb-icon">?</span>
          <span className="orb-label">Guide</span>
        </button>
      </div>

      {/* Floating Audio Control Popover */}
      {showAudio && (
        <div className="floating-audio-popover" role="dialog" aria-label="Pengaturan Backsound & SFX">
          <div className="popover-head">
            <strong>Office Audio &amp; Lo-Fi</strong>
            <button type="button" className="icon-close" onClick={() => setShowAudio(false)} aria-label="Tutup">
              &times;
            </button>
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
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.02}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
              />
            </label>

            <label className="audio-check">
              <input
                type="checkbox"
                checked={sfxOn}
                onChange={(e) => setSfxOn(e.target.checked)}
              />
              <span>Micro SFX (Handoff, Done, Error)</span>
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
                <option value="synth">Built-in Lo-Fi Synth (Auto Siang/Malam)</option>
                {localTracks.map((tr) => (
                  <option key={tr.url} value={tr.url}>
                    Local: {tr.name}
                  </option>
                ))}
              </select>
            </label>

            <p className="empty-state">
              Tip: Mode Malam otomatis menambah rintik hujan lembut. Taruh file <code>.mp3</code> di{" "}
              <code>assets/audio/</code> untuk memutar lagu lokalmu.
            </p>
          </div>
        </div>
      )}

      {/* Floating Live Activity Popover (only when toggled) */}
      {showFeed && (
        <div className="floating-feed-popover" role="dialog" aria-label="Live Activity Feed">
          <div className="popover-head">
            <strong>Live Activity Feed</strong>
            <button type="button" className="icon-close" onClick={() => setShowFeed(false)} aria-label="Tutup">
              &times;
            </button>
          </div>
          <div className="feed-list">
            {events.length === 0 ? (
              <p className="empty-state">
                Belum ada aktivitas. Klik <strong>Demo</strong> di kanan atas atau jalankan <code>agy</code> di terminal.
              </p>
            ) : (
              events
                .slice()
                .reverse()
                .slice(0, 30)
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
      )}

      {/* Floating Character Command Card (opens when clicking a character or dock avatar) */}
      {selectedRole && (
        <div className="floating-command-card" role="dialog" aria-label={`Perintah untuk ${selectedRole.name}`}>
          <div className="popover-head">
            <div className="cmd-role-head">
              <span className="cmd-avatar" style={{ background: selectedRole.avatarTheme.shirt }}>
                {ROLE_ICON[selectedRole.roleId] ?? selectedRole.roleId.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <strong>{selectedRole.name}</strong>
                <div className="cmd-sub">
                  {selectedRole.title} &bull; <code>{selectedRole.executionMode}</code>
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                className={`srv-chip ${followRoleId === selectedRole.roleId ? "active" : ""}`}
                onClick={() =>
                  setFollowRoleId((cur) => (cur === selectedRole.roleId ? null : selectedRole.roleId))
                }
                title="Kamera ikuti karakter ini secara sinematik"
              >
                {followRoleId === selectedRole.roleId ? "FOLLOWING" : "FOLLOW CAM"}
              </button>
              <span
                className="mini-badge"
                style={{
                  background: getStateMeta(selectedAgent?.state ?? "idle").bg,
                  color: getStateMeta(selectedAgent?.state ?? "idle").fg
                }}
              >
                {getStateMeta(selectedAgent?.state ?? "idle").label}
              </span>
              <button
                type="button"
                className="icon-close"
                onClick={() => setSelectedRoleId(null)}
                aria-label="Tutup panel karakter"
              >
                &times;
              </button>
            </div>
          </div>

          <div className="srv-filters" style={{ marginBottom: 8 }}>
            <button
              type="button"
              className={`srv-chip ${cardTab === "task" ? "active" : ""}`}
              onClick={() => setCardTab("task")}
            >
              TUGAS &amp; LIVE OUTPUT
            </button>
            <button
              type="button"
              className={`srv-chip ${cardTab === "train" ? "active" : ""}`}
              onClick={() => setCardTab("train")}
            >
              TRAIN SOP (SKILL.MD)
            </button>
          </div>

          {cardTab === "task" ? (
            <>
              <form onSubmit={handleDispatch} className="dispatch-form">
                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={`Beri tugas ke ${selectedRole.name} (dijalankan via agy lokal)...`}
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

              {selectedAgent?.recentFiles && selectedAgent.recentFiles.length > 0 && (
                <div className="files-strip">
                  <span className="cmd-sub">Files diubah:</span>
                  {selectedAgent.recentFiles.slice(0, 4).map((f) => (
                    <code key={f} className="file-pill">{f}</code>
                  ))}
                </div>
              )}

              {selectedRoleTasks.length > 0 && (
                <div className="mini-tasks">
                  {selectedRoleTasks.map((t) => (
                    <div key={t.taskId} className="mini-task-block">
                      <div className="mini-task-row">
                        <span className="mini-task-status">{t.status.toUpperCase()}</span>
                        <span className="mini-task-text">{t.prompt}</span>
                        {t.status === "running" && (
                          <button type="button" className="btn-cancel" onClick={() => handleCancelTask(t.taskId)}>
                            Stop
                          </button>
                        )}
                      </div>
                      {t.outputLog && (
                        <FormattedOutput
                          text={t.outputLog}
                          title={`Output ${selectedRole.name} (${t.taskId})`}
                          compact
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="dispatch-form">
              <textarea
                rows={7}
                value={skillDraft}
                onChange={(e) => setSkillDraft(e.target.value)}
                style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12 }}
              />
              <div className="form-footer">
                <select
                  aria-label="Default Effort"
                  value={effort}
                  onChange={(e) => setEffort(e.target.value as EffortLevel)}
                >
                  <option value="low">Default: Low (Hemat)</option>
                  <option value="medium">Default: Medium</option>
                  <option value="high">Default: High</option>
                </select>
                <button type="button" className="btn-primary" disabled={skillSaving} onClick={handleSaveSkill}>
                  {skillSaving ? "Menyimpan..." : "Simpan SOP"}
                </button>
              </div>
              {feedback && (
                <p className={`feedback ${feedback.kind === "err" ? "feedback-err" : "feedback-ok"}`}>
                  {feedback.text}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating Server Rack Console Modal (opens when clicking the Server Rack in the office!) */}
      {showServerRack && (
        <div className="server-rack-modal" role="dialog" aria-label="Server Rack - Live Task Monitor">
          <div className="popover-head">
            <div className="cmd-role-head">
              <span className="cmd-avatar" style={{ background: "#0F766E" }}>SRV</span>
              <div>
                <strong>Server Rack &mdash; Live Process Monitor</strong>
                <div className="cmd-sub">Klik rak server di kantor kapan saja &bull; 0 Token Overhead</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <a
                href="http://127.0.0.1:4174/"
                target="_blank"
                rel="noreferrer"
                className="btn-popout"
              >
                Pop-out &#8599;
              </a>
              <button
                type="button"
                className="icon-close"
                onClick={() => setShowServerRack(false)}
                aria-label="Tutup Server Rack Console"
              >
                &times;
              </button>
            </div>
          </div>

          <div className="srv-kpis">
            <div className="srv-kpi"><span>Running</span><strong>{runningTaskCount}</strong></div>
            <div className="srv-kpi"><span>Active Agents</span><strong>{activeCount}</strong></div>
            <div className="srv-kpi"><span>Total Tasks</span><strong>{tasks.length}</strong></div>
            <div className="srv-kpi"><span>Tokens</span><strong>{totalTrackedTokens.toLocaleString("id-ID")}</strong></div>
          </div>

          <div className="srv-filters">
            <button
              type="button"
              className={`srv-chip ${serverTab === "live" ? "active" : ""}`}
              onClick={() => setServerTab("live")}
            >
              LIVE TASKS
            </button>
            <button
              type="button"
              className={`srv-chip ${serverTab === "replay" ? "active" : ""}`}
              onClick={() => setServerTab("replay")}
            >
              SESSION REPLAY ({replayDays.reduce((a, d) => a + d.count, 0)})
            </button>
          </div>

          {serverTab === "live" ? (
            <>
              <div className="srv-filters">
                {(["all", "running", "completed", "failed", "cancelled"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`srv-chip ${taskFilter === f ? "active" : ""}`}
                    onClick={() => setTaskFilter(f)}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>

              <div className="srv-task-list">
                {filteredTasks.length === 0 ? (
                  <p className="empty-state">
                    Belum ada proses task pada filter ini. Klik karakter di kantor untuk mengirim tugas ke <code>agy</code> atau klik <strong>Demo</strong>.
                  </p>
                ) : (
                  filteredTasks.map((t) => (
                    <div key={t.taskId} className="srv-task-card">
                      <div className="srv-task-top">
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span className={`srv-badge srv-st-${t.status}`}>{t.status}</span>
                          <strong>{t.roleId.toUpperCase()}</strong>
                          <span className="cmd-sub">{t.taskId}</span>
                        </div>
                        {t.status === "running" && (
                          <button type="button" className="btn-cancel" onClick={() => handleCancelTask(t.taskId)}>
                            Cancel PID {t.pid ?? "-"}
                          </button>
                        )}
                      </div>
                      <p className="srv-prompt">{t.prompt}</p>
                      {t.filesTouched && t.filesTouched.length > 0 && (
                        <div className="files-strip">
                          {t.filesTouched.map((f) => (
                            <code key={f} className="file-pill">{f}</code>
                          ))}
                        </div>
                      )}
                      {t.outputLog && (
                        <FormattedOutput
                          text={t.outputLog}
                          title={`Output ${t.roleId.toUpperCase()} (${t.taskId})`}
                        />
                      )}
                      {t.summary && !t.outputLog && <p className="feedback feedback-ok">{t.summary}</p>}
                      {t.errorMessage && <p className="feedback feedback-err">{t.errorMessage}</p>}
                      <div className="srv-meta">
                        <span>Durasi: {formatDuration(t.startedAt, t.finishedAt)}</span>
                        <span>Effort: {t.effort}</span>
                        <span>Tokens: {t.totalTokens != null ? t.totalTokens.toLocaleString("id-ID") : "-"}</span>
                        <span>PID: {t.pid ?? "-"}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <p className="cmd-sub" style={{ margin: 0 }}>
                Multi-CLI Hook Endpoint: <code>POST http://127.0.0.1:4173/api/v1/hooks/agy|claude|codex|gemini</code>
              </p>
            </>
          ) : (
            <div className="dispatch-form">
              <div className="form-footer">
                <select
                  aria-label="Pilih Tanggal Log"
                  value={replayDate}
                  onChange={(e) => setReplayDate(e.target.value)}
                >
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
                <select
                  aria-label="Kecepatan Replay"
                  value={replaySpeed}
                  onChange={(e) => setReplaySpeed(Number(e.target.value))}
                >
                  <option value={1}>Speed: 1x</option>
                  <option value={2}>Speed: 2x</option>
                  <option value={4}>Speed: 4x</option>
                </select>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!replayDate || replayEvents.length === 0}
                  onClick={async () => {
                    await fetch("/api/v1/replay/play", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ date: replayDate, speed: replaySpeed })
                    });
                    setShowServerRack(false);
                    triggerToast(`Memutar ulang ${Math.min(60, replayEvents.length)} event (${replaySpeed}x)`);
                  }}
                >
                  &#9654; Putar di Kantor
                </button>
              </div>

              {replayEvents.length > 0 && (
                <div className="srv-task-card">
                  <label className="audio-row">
                    <span>Timeline Scrubber: Event #{replayIdx + 1} / {replayEvents.length}</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, replayEvents.length - 1)}
                      value={replayIdx}
                      onChange={(e) => setReplayIdx(Number(e.target.value))}
                    />
                  </label>
                  {replayEvents[replayIdx] && (
                    <div style={{ marginTop: 8 }}>
                      <div className="srv-task-top">
                        <strong>{replayEvents[replayIdx].roleId.toUpperCase()}</strong>
                        <span className="cmd-sub">{replayEvents[replayIdx].timestamp.slice(11, 19)}</span>
                      </div>
                      <p className="srv-prompt">{replayEvents[replayIdx].payload.summary}</p>
                      <div className="srv-meta">
                        <span>State: {replayEvents[replayIdx].payload.mappedState}</span>
                        <span>Tool: {replayEvents[replayIdx].payload.toolName ?? "-"}</span>
                        <span>Source: {replayEvents[replayIdx].source}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showHire && (
        <HireRoleModal
          onClose={() => setShowHire(false)}
          onHired={(role) => setSelectedRoleId(role.roleId)}
        />
      )}

      {showMission && (
        <MissionModal
          onClose={() => setShowMission(false)}
          onDispatched={() => setShowServerRack(true)}
        />
      )}

      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}

      {/* HUD Bottom-Center: Floating Game Party Dock */}
      <nav className="hud-party-dock" aria-label="Pilih Karakter Agent">
        {roles.map((r) => {
          const ag = agents.find((a) => a.roleId === r.roleId);
          const st = ag?.state ?? "idle";
          const meta = getStateMeta(st);
          const isSelected = selectedRoleId === r.roleId;
          return (
            <button
              key={r.roleId}
              type="button"
              className={`dock-slot ${isSelected ? "dock-selected" : ""} ${st !== "idle" ? "dock-busy" : ""}`}
              onClick={() => {
                setSelectedRoleId((prev) => (prev === r.roleId ? null : r.roleId));
                setShowFeed(false);
                setShowServerRack(false);
                setShowAudio(false);
                setShowHire(false);
                setShowMission(false);
              }}
              title={`${r.name} (${meta.label})`}
            >
              <span className="dock-avatar" style={{ background: r.avatarTheme.shirt }}>
                {ROLE_ICON[r.roleId] ?? r.roleId.slice(0, 2).toUpperCase()}
                <span
                  className="dock-state-dot"
                  style={{ background: st === "idle" ? "#94A3B8" : meta.fg }}
                />
              </span>
              <span className="dock-name">{r.name}</span>
            </button>
          );
        })}

        <button
          type="button"
          className="dock-slot dock-hire"
          onClick={() => {
            setShowHire(true);
            setSelectedRoleId(null);
            setShowFeed(false);
            setShowServerRack(false);
            setShowAudio(false);
            setShowMission(false);
          }}
          title="Hire / Tambah Agent Role Baru"
        >
          <span className="dock-avatar" style={{ background: "#0F766E" }}>+</span>
          <span className="dock-name">Hire</span>
        </button>
      </nav>
    </div>
  );
};
