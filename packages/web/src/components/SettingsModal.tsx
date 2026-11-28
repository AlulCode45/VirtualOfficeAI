import React, { useEffect, useState } from "react";
import {
  DEFAULT_OFFICE_SETTINGS,
  type EffortLevel,
  type ExecutionMode,
  type ModelOption,
  type OfficeSettings,
  type RoleProfile
} from "@vo/shared";

interface SettingsModalProps {
  settings: OfficeSettings;
  roles: RoleProfile[];
  onClose: () => void;
  onSaved: (next: OfficeSettings) => void;
  onRoleUpdated: () => void;
  onRoleDeleted: (roleId: string) => void;
}

type SettingsTab = "ai" | "roles" | "workspace";

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  roles,
  onClose,
  onSaved,
  onRoleUpdated,
  onRoleDeleted
}) => {
  const [tab, setTab] = useState<SettingsTab>("ai");
  const [draft, setDraft] = useState<OfficeSettings>({ ...DEFAULT_OFFICE_SETTINGS, ...settings });
  const [extraDirsText, setExtraDirsText] = useState((settings.extraDirs ?? []).join("\n"));
  const [models, setModels] = useState<ModelOption[]>([
    { id: "default", label: "Default (Ikuti konfigurasi CLI)" }
  ]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Per-role drafts
  const [roleDrafts, setRoleDrafts] = useState<
    Record<string, { defaultModel: string; defaultEffort: EffortLevel; executionMode: ExecutionMode }>
  >(() => {
    const map: Record<string, { defaultModel: string; defaultEffort: EffortLevel; executionMode: ExecutionMode }> = {};
    for (const r of roles) {
      map[r.roleId] = {
        defaultModel: r.defaultModel || "default",
        defaultEffort: r.defaultEffort || "low",
        executionMode: r.executionMode || "auto"
      };
    }
    return map;
  });

  const fetchModels = async (refresh = false) => {
    setLoadingModels(true);
    try {
      const res = await fetch(`/api/v1/models${refresh ? "?refresh=1" : ""}`);
      if (res.ok) {
        const data = (await res.json()) as { models?: ModelOption[] };
        if (Array.isArray(data.models) && data.models.length > 0) {
          setModels(data.models);
        }
      }
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    fetchModels(false);
  }, []);

  useEffect(() => {
    setRoleDrafts((prev) => {
      const next: typeof prev = {};
      for (const r of roles) {
        next[r.roleId] = prev[r.roleId] ?? {
          defaultModel: r.defaultModel || "default",
          defaultEffort: r.defaultEffort || "low",
          executionMode: r.executionMode || "auto"
        };
      }
      return next;
    });
  }, [roles]);

  const handleSaveGlobal = async () => {
    setSaving(true);
    try {
      const extraDirs = extraDirsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/v1/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, extraDirs })
      });
      if (res.ok) {
        const data = (await res.json()) as { settings: OfficeSettings };
        onSaved(data.settings);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRoles = async () => {
    setSaving(true);
    try {
      await Promise.all(
        roles.map((r) => {
          const rd = roleDrafts[r.roleId];
          if (!rd) return Promise.resolve();
          return fetch(`/api/v1/roles/${encodeURIComponent(r.roleId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(rd)
          });
        })
      );
      onRoleUpdated();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async (roleId: string) => {
    setDeletingId(roleId);
    try {
      const res = await fetch(`/api/v1/roles/${encodeURIComponent(roleId)}`, { method: "DELETE" });
      if (res.ok) {
        setConfirmDeleteId(null);
        onRoleDeleted(roleId);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleResetDefault = () => {
    setDraft({ ...DEFAULT_OFFICE_SETTINGS });
    setExtraDirsText("");
  };

  const ensureModelInOptions = (current: string) => {
    if (!current || models.some((m) => m.id === current)) return models;
    return [...models, { id: current, label: `${current} (custom)` }];
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="settings-modal" role="dialog" aria-label="Pengaturan Virtual Office" onClick={(e) => e.stopPropagation()}>
        <div className="popover-head">
          <div>
            <strong>⚙ Pengaturan Virtual Office</strong>
            <div className="guide-sub">Atur model AI, AI Router, per-role model, dan folder akses eksternal</div>
          </div>
          <button type="button" className="icon-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <div className="settings-tabs">
          <button type="button" className={`stab ${tab === "ai" ? "active" : ""}`} onClick={() => setTab("ai")}>
            🧠 Model &amp; AI Router
          </button>
          <button type="button" className={`stab ${tab === "roles" ? "active" : ""}`} onClick={() => setTab("roles")}>
            👥 Model Per Role ({roles.length})
          </button>
          <button
            type="button"
            className={`stab ${tab === "workspace" ? "active" : ""}`}
            onClick={() => setTab("workspace")}
          >
            📁 Workspace &amp; CLI
          </button>
        </div>

        {tab === "ai" && (
          <div className="settings-body">
            <div className="settings-section">
              <div className="settings-section-head">
                <span className="settings-section-title">Model Eksekusi Default</span>
                <button
                  type="button"
                  className="btn-ghost-xs"
                  disabled={loadingModels}
                  onClick={() => fetchModels(true)}
                >
                  {loadingModels ? "Memuat..." : "↻ Refresh Daftar Model"}
                </button>
              </div>
              <label className="settings-field">
                <span>Model Default Agent</span>
                <select
                  value={draft.defaultModel}
                  onChange={(e) => setDraft({ ...draft, defaultModel: e.target.value })}
                >
                  {ensureModelInOptions(draft.defaultModel).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.id})
                    </option>
                  ))}
                </select>
                <small>Dipakai oleh semua role yang modelnya masih &ldquo;default&rdquo;.</small>
              </label>

              <div className="settings-row-2">
                <label className="settings-field">
                  <span>Effort Default</span>
                  <select
                    value={draft.defaultEffort}
                    onChange={(e) => setDraft({ ...draft, defaultEffort: e.target.value as EffortLevel })}
                  >
                    <option value="low">Low (Cepat &amp; Hemat)</option>
                    <option value="medium">Medium (Seimbang)</option>
                    <option value="high">High (Analisis Mendalam)</option>
                  </select>
                </label>
                <label className="settings-field">
                  <span>Execution Mode</span>
                  <select
                    value={draft.executionMode}
                    onChange={(e) => setDraft({ ...draft, executionMode: e.target.value as ExecutionMode })}
                  >
                    <option value="auto">auto (Otomatis — Disarankan)</option>
                    <option value="accept-edits">accept-edits (Setujui Edit)</option>
                    <option value="plan">plan (Hanya Rencana / Read-only)</option>
                  </select>
                </label>
              </div>

              <label className="settings-field">
                <span>Batas Waktu Tugas / Timeout (detik — 0 = Tanpa Batas)</span>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  value={draft.taskTimeoutSec ?? 0}
                  onChange={(e) => setDraft({ ...draft, taskTimeoutSec: Math.max(0, Number(e.target.value) || 0) })}
                />
                <small>Default <code>0</code> (tunggu sampai agent selesai, cocok untuk analisis proyek besar; bisa dihentikan kapan saja lewat tombol Stop).</small>
              </label>

              <label className="settings-checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(draft.useSandbox)}
                  onChange={(e) => setDraft({ ...draft, useSandbox: e.target.checked })}
                />
                <span>
                  <strong>Sandbox Mode (<code>--sandbox</code>)</strong> — jalankan perintah terminal di dalam sandbox terbatas.
                </span>
              </label>

              <label className="settings-checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(draft.autoApproveCommands)}
                  onChange={(e) => setDraft({ ...draft, autoApproveCommands: e.target.checked })}
                />
                <span>
                  <strong>Auto-Approve Perintah Terminal (<code>--dangerously-skip-permissions</code>)</strong> — aktifkan
                  jika perintah seperti <code>ls</code> / <code>git status</code> ditolak di mode non-interaktif (khusus proyek lokal tepercaya).
                </span>
              </label>
            </div>

            <div className="settings-section">
              <div className="settings-section-head">
                <span className="settings-section-title">Tahap 2: Analisis &amp; Auto-Assign</span>
              </div>
              <label className="settings-checkbox">
                <input
                  type="checkbox"
                  checked={draft.useAiRouter}
                  onChange={(e) => setDraft({ ...draft, useAiRouter: e.target.checked })}
                />
                <span>
                  <strong>Gunakan AI Router</strong> (AI menganalisis prompt &amp; memilih role secara cerdas; otomatis
                  fallback ke rule-based jika gagal)
                </span>
              </label>

              {draft.useAiRouter && (
                <>
                  <label className="settings-field">
                    <span>Model Khusus AI Router</span>
                    <select
                      value={draft.routerModel}
                      onChange={(e) => setDraft({ ...draft, routerModel: e.target.value })}
                    >
                      {ensureModelInOptions(draft.routerModel).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.id})
                        </option>
                      ))}
                    </select>
                    <small>Tips: pilih model ringan/cepat (mis. Flash / Low) agar analisis assign cepat.</small>
                  </label>

                  <div className="settings-row-2">
                    <label className="settings-field">
                      <span>Effort AI Router</span>
                      <select
                        value={draft.routerEffort}
                        onChange={(e) => setDraft({ ...draft, routerEffort: e.target.value as EffortLevel })}
                      >
                        <option value="low">Low (Disarankan)</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </label>
                    <label className="settings-field">
                      <span>Timeout AI Router (detik)</span>
                      <input
                        type="number"
                        min={10}
                        max={180}
                        value={draft.routerTimeoutSec}
                        onChange={(e) => setDraft({ ...draft, routerTimeoutSec: Number(e.target.value) || 30 })}
                      />
                    </label>
                  </div>
                </>
              )}
            </div>

            <div className="form-footer">
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button type="button" className="btn-ghost-xs" onClick={handleResetDefault}>
                  Reset Default
                </button>
                <span className="cmd-sub">Disimpan ke .vo-data/settings.json</span>
              </div>
              <button type="button" className="btn-primary" disabled={saving} onClick={handleSaveGlobal}>
                {saving ? "Menyimpan..." : "Simpan Pengaturan"}
              </button>
            </div>
          </div>
        )}

        {tab === "roles" && (
          <div className="settings-body">
            <div className="settings-role-list">
              {roles.map((r) => {
                const rd = roleDrafts[r.roleId] ?? {
                  defaultModel: r.defaultModel || "default",
                  defaultEffort: r.defaultEffort || "low",
                  executionMode: r.executionMode || "auto"
                };
                return (
                  <div key={r.roleId} className="settings-role-row">
                    <div className="settings-role-info">
                      <span className="chip-dot" style={{ background: r.avatarTheme.shirt }} />
                      <div>
                        <strong>{r.name}</strong>
                        <small>{r.title}</small>
                      </div>
                    </div>
                    <select
                      aria-label={`Model ${r.name}`}
                      value={rd.defaultModel}
                      onChange={(e) =>
                        setRoleDrafts({
                          ...roleDrafts,
                          [r.roleId]: { ...rd, defaultModel: e.target.value }
                        })
                      }
                    >
                      {ensureModelInOptions(rd.defaultModel).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id === "default" ? "Ikuti Default Global" : m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Effort ${r.name}`}
                      value={rd.defaultEffort}
                      onChange={(e) =>
                        setRoleDrafts({
                          ...roleDrafts,
                          [r.roleId]: { ...rd, defaultEffort: e.target.value as EffortLevel }
                        })
                      }
                    >
                      <option value="low">Low</option>
                      <option value="medium">Med</option>
                      <option value="high">High</option>
                    </select>
                    <div className="settings-role-del">
                      {r.isDefault ? (
                        <span className="role-core-tag" title="Role bawaan sistem">Core</span>
                      ) : confirmDeleteId === r.roleId ? (
                        <button
                          type="button"
                          className="btn-danger-xs"
                          disabled={deletingId === r.roleId}
                          onClick={() => handleDeleteRole(r.roleId)}
                        >
                          {deletingId === r.roleId ? "..." : "Yakin?"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-ghost-xs"
                          title={`Hapus role ${r.name}`}
                          onClick={() => setConfirmDeleteId(r.roleId)}
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="form-footer">
              <span className="cmd-sub">Disimpan ke office/roles.json</span>
              <button type="button" className="btn-primary" disabled={saving} onClick={handleSaveRoles}>
                {saving ? "Menyimpan..." : "Simpan Model Per Role"}
              </button>
            </div>
          </div>
        )}

        {tab === "workspace" && (
          <div className="settings-body">
            <label className="settings-field">
              <span>CLI Binary</span>
              <input
                type="text"
                value={draft.cliBin}
                onChange={(e) => setDraft({ ...draft, cliBin: e.target.value })}
                placeholder="agy"
              />
              <small>Default: <code>agy</code>. Bisa diganti jika binary CLI berada di path khusus.</small>
            </label>

            <label className="settings-field">
              <span>Extra Directories (--add-dir) — 1 path per baris</span>
              <textarea
                rows={4}
                value={extraDirsText}
                onChange={(e) => setExtraDirsText(e.target.value)}
                placeholder={"/Users/macbookair/Project/simple-pos\n/Users/macbookair/Project/kuratorku"}
                style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}
              />
              <small>
                Folder yang ditulis di sini otomatis selalu boleh dibaca/dianalisis oleh agent tanpa perlu mengetik
                path lengkap setiap kali.
              </small>
            </label>

            <div className="form-footer">
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button type="button" className="btn-ghost-xs" onClick={handleResetDefault}>
                  Reset Default
                </button>
                <span className="cmd-sub">Disimpan ke .vo-data/settings.json</span>
              </div>
              <button type="button" className="btn-primary" disabled={saving} onClick={handleSaveGlobal}>
                {saving ? "Menyimpan..." : "Simpan Pengaturan"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
