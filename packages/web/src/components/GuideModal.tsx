import React, { useState } from "react";

interface GuideModalProps {
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<"start" | "controls" | "pro">("start");

  return (
    <div className="server-rack-modal" style={{ width: "min(680px, calc(100vw - 32px))" }} role="dialog" aria-label="Panduan Virtual Office AI">
      <div className="popover-head">
        <div className="cmd-role-head">
          <span className="cmd-avatar" style={{ background: "#2563EB" }}>?</span>
          <div>
            <strong>Panduan Virtual Office AI</strong>
            <div className="cmd-sub">Dokumentasi cepat langsung di dalam kantor &bull; Tekan Esc untuk menutup</div>
          </div>
        </div>
        <button type="button" className="icon-close" onClick={onClose} aria-label="Tutup Panduan">
          &times;
        </button>
      </div>

      <div className="srv-filters">
        <button type="button" className={`srv-chip ${tab === "start" ? "active" : ""}`} onClick={() => setTab("start")}>
          1. MULAI CEPAT
        </button>
        <button type="button" className={`srv-chip ${tab === "controls" ? "active" : ""}`} onClick={() => setTab("controls")}>
          2. KONTROL &amp; OBJEK KANTOR
        </button>
        <button type="button" className={`srv-chip ${tab === "pro" ? "active" : ""}`} onClick={() => setTab("pro")}>
          3. FITUR PRO &amp; INSTALLER
        </button>
      </div>

      <div className="guide-body">
        {tab === "start" && (
          <div className="guide-stack">
            <div className="guide-box">
              <h3>A. Observer Mode (0 Token Tambahan)</h3>
              <p>
                Jalankan <code>agy</code> di terminal seperti biasa. Hook lokal di <code>.agents/hooks.json</code> otomatis
                mengirim status ke kantor 2D secara realtime tanpa menambah 1 token pun.
              </p>
            </div>
            <div className="guide-box">
              <h3>B. Kirim Tugas Langsung ke Role</h3>
              <p>
                Klik karakter di kantor (atau avatar <code>OW / PM / FE / BE / QA</code> di Dock bawah), ketik instruksi,
                pilih <strong>Effort: Low</strong> untuk hemat token, lalu klik <strong>Kirim Tugas</strong>.
              </p>
            </div>
            <div className="guide-box">
              <h3>C. Baca Hasil &amp; Pantau Proses</h3>
              <p>
                Output otomatis terformat rapi (checklist, bold, badge kode) di kartu karakter maupun di{" "}
                <strong>Rak Server</strong> (pojok kanan bawah). Klik <strong>Perbesar &#8599;</strong> untuk tampilan baca penuh
                atau <strong>Copy</strong> untuk menyalin.
              </p>
            </div>
            <div className="guide-box">
              <h3>D. Jalankan Semua Server Sekaligus</h3>
              <p>
                Di terminal cukup jalankan <code>npm run office</code> untuk menyalakan Bridge (4173), Task Monitor (4174),
                dan Web 2D HQ (5173) bersamaan.
              </p>
            </div>
          </div>
        )}

        {tab === "controls" && (
          <div className="guide-grid">
            <div className="guide-item"><strong>&#9654; Demo</strong><span>Simulasi 5 agent + handoff tiket (0 token)</span></div>
            <div className="guide-item"><strong>&#9733; Mission</strong><span>1 Goal &rarr; draft tim 0 token &rarr; Approve &rarr; jalan</span></div>
            <div className="guide-item"><strong>&#9672; Oak / Cyber / Matcha</strong><span>Ganti tema interior kantor 1-klik</span></div>
            <div className="guide-item"><strong>&#9728; Siang / &#9790; Malam</strong><span>Ganti cuaca jendela (awan vs bintang &amp; hujan)</span></div>
            <div className="guide-item"><strong>&#9834; Music</strong><span>Lo-Fi Synth adaptif, rintik hujan, SFX, &amp; MP3 lokal</span></div>
            <div className="guide-item"><strong>&#9776; Server / Klik Rak Server</strong><span>Pantau PID, Token Usage, Cancel, &amp; Session Replay</span></div>
            <div className="guide-item"><strong>Scroll / Drag / Follow Cam</strong><span>Zoom in/out, geser kantor, &amp; ikuti karakter berjalan</span></div>
            <div className="guide-item"><strong>Klik Kucing Mochi</strong><span>Elus kucing kantor untuk memunculkan hati &hearts;</span></div>
            <div className="guide-item"><strong>+ Hire (Dock Bawah)</strong><span>Rekrut role baru (mis. DevOps, Designer, Security)</span></div>
            <div className="guide-item"><strong>Tombol Esc</strong><span>Tutup cepat seluruh modal / kartu yang terbuka</span></div>
          </div>
        )}

        {tab === "pro" && (
          <div className="guide-stack">
            <div className="guide-box">
              <h3>Melatih SOP Role (Train SOP)</h3>
              <p>
                Klik karakter mana pun &rarr; buka tab <strong>TRAIN SOP (SKILL.MD)</strong> &rarr; ubah aturan kerja &amp;
                default effort &rarr; klik <strong>Simpan SOP</strong>. Otomatis tersimpan ke <code>.agents/skills/vo-role-&lt;id&gt;/SKILL.md</code>.
              </p>
            </div>
            <div className="guide-box">
              <h3>Session Replay (Putar Ulang Aktivitas)</h3>
              <p>
                Klik <strong>Rak Server</strong> &rarr; tab <strong>SESSION REPLAY</strong> &rarr; pilih tanggal log &rarr;
                klik <strong>&#9654; Putar di Kantor</strong> (`1x / 2x / 4x`, 0 token) atau geser slider timeline.
              </p>
            </div>
            <div className="guide-box">
              <h3>Pasang di Proyek Lain (Multi-CLI)</h3>
              <pre className="md-pre"><code>npm run vo:install -- /path/ke/proyek-lain --cli all</code></pre>
              <p style={{ marginTop: 6 }}>
                Mendukung <code>agy</code>, <code>claude</code>, <code>codex</code>, dan <code>gemini</code> lewat{" "}
                <code>POST /api/v1/hooks/:cli</code>.
              </p>
            </div>
            <div className="guide-box">
              <h3>Musik MP3 Pribadi</h3>
              <p>
                Taruh file <code>.mp3 / .ogg / .wav</code> di folder <code>assets/audio/</code> (otomatis di-<code>.gitignore</code>),
                lalu pilih di orb <strong>&#9834; Music</strong>.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
