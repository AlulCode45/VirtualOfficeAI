import React, { useState } from "react";
import type { EffortLevel, ExecutionMode, MissionStep, RoleProfile } from "@vo/shared";

interface HireRoleModalProps {
  onClose: () => void;
  onHired: (role: RoleProfile) => void;
}

export const HireRoleModal: React.FC<HireRoleModalProps> = ({ onClose, onHired }) => {
  const [roleId, setRoleId] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [shirtColor, setShirtColor] = useState("#0284C7");
  const [defaultEffort, setDefaultEffort] = useState<EffortLevel>("low");
  const [executionMode, setExecutionMode] = useState<ExecutionMode>("accept-edits");
  const [skillMarkdown, setSkillMarkdown] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/v1/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleId: roleId.trim().toLowerCase(),
          name: name.trim(),
          title: title.trim(),
          shirtColor,
          defaultEffort,
          executionMode,
          skillMarkdown
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Gagal merekrut role baru.");
      } else {
        onHired(data.role);
        onClose();
      }
    } catch {
      setErr("Bridge Server tidak dapat dihubungi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="server-rack-modal" style={{ width: "min(500px, calc(100vw - 32px))" }} role="dialog" aria-label="Hire Role Baru">
      <div className="popover-head">
        <strong>Hire / Tambah Agent Role Baru</strong>
        <button type="button" className="icon-close" onClick={onClose} aria-label="Tutup">&times;</button>
      </div>
      <form onSubmit={handleSubmit} className="dispatch-form">
        <div className="two-col">
          <label className="audio-row">
            <span>Role ID (slug)</span>
            <input
              type="text"
              required
              placeholder="devops / designer"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
            />
          </label>
          <label className="audio-row">
            <span>Nama Tampilan</span>
            <input
              type="text"
              required
              placeholder="DevOps Engineer"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </div>

        <div className="two-col">
          <label className="audio-row">
            <span>Jobdesk Singkat</span>
            <input
              type="text"
              placeholder="CI/CD, Docker & Infra"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="audio-row">
            <span>Warna Baju Avatar</span>
            <input
              type="color"
              value={shirtColor}
              onChange={(e) => setShirtColor(e.target.value)}
              style={{ height: 36, padding: 2 }}
            />
          </label>
        </div>

        <div className="two-col">
          <label className="audio-row">
            <span>Default Effort</span>
            <select value={defaultEffort} onChange={(e) => setDefaultEffort(e.target.value as EffortLevel)}>
              <option value="low">Low (Hemat Token)</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label className="audio-row">
            <span>Execution Mode</span>
            <select value={executionMode} onChange={(e) => setExecutionMode(e.target.value as ExecutionMode)}>
              <option value="auto">auto (Otomatis)</option>
              <option value="accept-edits">accept-edits (Edit Kode)</option>
              <option value="plan">plan (Read-only / Rencana)</option>
            </select>
          </label>
        </div>

        <label className="audio-row">
          <span>SOP / SKILL.md Awal (Opsional, &le; 500 token disarankan)</span>
          <textarea
            rows={4}
            placeholder="Kosongkan untuk template SOP otomatis..."
            value={skillMarkdown}
            onChange={(e) => setSkillMarkdown(e.target.value)}
          />
        </label>

        {err && <p className="feedback feedback-err">{err}</p>}
        <div className="form-footer">
          <span className="cmd-sub">Otomatis disimpan ke .agents/skills/vo-role-&lt;id&gt;/SKILL.md</span>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Menyimpan..." : "Rekrut Agent"}
          </button>
        </div>
      </form>
    </div>
  );
};

interface MissionModalProps {
  onClose: () => void;
  onDispatched: () => void;
}

export const MissionModal: React.FC<MissionModalProps> = ({ onClose, onDispatched }) => {
  const [goal, setGoal] = useState("");
  const [steps, setSteps] = useState<Array<MissionStep & { enabled: boolean }>>([]);
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const handlePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim()) return;
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/v1/missions/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: goal.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ kind: "err", text: data.error || "Gagal menyusun rencana." });
      } else {
        setSteps((data.steps as MissionStep[]).map((s) => ({ ...s, enabled: true })));
        setMsg({ kind: "ok", text: "Draft rencana siap (0 token). Centang & edit sebelum Approve." });
      }
    } catch {
      setMsg({ kind: "err", text: "Bridge Server tidak dapat dihubungi." });
    } finally {
      setLoading(false);
    }
  };

  const handleExecute = async () => {
    const selected = steps.filter((s) => s.enabled && s.prompt.trim());
    if (selected.length === 0) {
      setMsg({ kind: "err", text: "Pilih minimal 1 role untuk dijalankan." });
      return;
    }
    setExecuting(true);
    setMsg(null);
    try {
      const res = await fetch("/api/v1/missions/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ steps: selected })
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ kind: "err", text: data.error || "Gagal menjalankan misi." });
      } else {
        onDispatched();
        onClose();
      }
    } catch {
      setMsg({ kind: "err", text: "Bridge Server tidak dapat dihubungi." });
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="server-rack-modal" role="dialog" aria-label="Team Mission Pipeline">
      <div className="popover-head">
        <div>
          <strong>Team Mission Pipeline (Human-in-the-Loop)</strong>
          <div className="cmd-sub">1 Goal &rarr; Draft Pembagian Tim (0 Token) &rarr; Kamu Approve &rarr; Eksekusi</div>
        </div>
        <button type="button" className="icon-close" onClick={onClose} aria-label="Tutup">&times;</button>
      </div>

      <form onSubmit={handlePlan} className="dispatch-form">
        <textarea
          rows={2}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Contoh: Tambahkan endpoint export CSV untuk riwayat task dan tombol download-nya di UI..."
        />
        <div className="form-footer">
          <span className="cmd-sub">Tidak ada token terpakai sampai kamu klik Approve &amp; Dispatch</span>
          <button type="submit" className="btn-primary" disabled={loading || !goal.trim()}>
            {loading ? "Menyusun..." : "Buat Rencana Tim (0 Token)"}
          </button>
        </div>
      </form>

      {msg && <p className={`feedback ${msg.kind === "err" ? "feedback-err" : "feedback-ok"}`}>{msg.text}</p>}

      {steps.length > 0 && (
        <>
          <div className="srv-task-list" style={{ maxHeight: 280 }}>
            {steps.map((st, idx) => (
              <div key={`${st.roleId}-${idx}`} className="srv-task-card">
                <div className="srv-task-top">
                  <label className="audio-check">
                    <input
                      type="checkbox"
                      checked={st.enabled}
                      onChange={(e) => {
                        const copy = steps.slice();
                        copy[idx] = { ...copy[idx], enabled: e.target.checked };
                        setSteps(copy);
                      }}
                    />
                    <strong>{st.roleId.toUpperCase()}</strong>
                    <span className="cmd-sub">{st.title}</span>
                  </label>
                  <select
                    value={st.effort ?? "low"}
                    onChange={(e) => {
                      const copy = steps.slice();
                      copy[idx] = { ...copy[idx], effort: e.target.value as EffortLevel };
                      setSteps(copy);
                    }}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  style={{ width: "100%", marginTop: 6 }}
                  value={st.prompt}
                  onChange={(e) => {
                    const copy = steps.slice();
                    copy[idx] = { ...copy[idx], prompt: e.target.value };
                    setSteps(copy);
                  }}
                />
              </div>
            ))}
          </div>
          <div className="form-footer">
            <span className="cmd-sub">{steps.filter((s) => s.enabled).length} role siap menerima tiket handoff</span>
            <button type="button" className="btn-primary" disabled={executing} onClick={handleExecute}>
              {executing ? "Mengirim ke Tim..." : "Approve & Dispatch Tim"}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
