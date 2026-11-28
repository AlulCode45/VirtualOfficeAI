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
              <h3>A. Alur 4 Tahap (🧠 AI Auto-Assign)</h3>
              <p>
                Cukup ketik perintah di <strong>Command Bar bawah</strong> (mode default <code>🧠 AI Auto-Assign</code>).
                Sistem otomatis berjalan urut: <strong>1. Prompt &rarr; 2. AI Analisis &amp; Assign Role &rarr; 3. Eksekusi &amp; Live Log &rarr; 4. Output Markdown</strong>.
              </p>
            </div>
            <div className="guide-box">
              <h3>B. Balas Agent &amp; Pause Pipeline (✋)</h3>
              <p>
                Jika agent bertanya atau butuh konfirmasi, status berubah menjadi <strong>✋ butuh jawaban</strong> dan pipeline otomatis dijeda.
                Balas langsung di kartu tugas (atau klik banner kuning) untuk melanjutkan sesi <code>--conversation</code> tanpa hilang konteks.
              </p>
            </div>
            <div className="guide-box">
              <h3>C. Atur Model &amp; Folder Akses (⚙ Settings)</h3>
              <p>
                Klik <strong>⚙ Settings</strong> di pojok kanan atas untuk memilih <strong>Model AI</strong> asli dari <code>agy models</code>,
                mengatur <strong>Model Per Role</strong>, mode AI Router, dan daftar folder <code>--add-dir</code>.
              </p>
            </div>
            <div className="guide-box">
              <h3>D. Jalankan di Proyek Mana Pun</h3>
              <p>
                Jalankan <code>npm run office</code> untuk proyek ini, atau{" "}
                <code>node scripts/start-office.mjs --workspace /path/proyek-lain</code> untuk proyek eksternal.
              </p>
            </div>
          </div>
        )}

        {tab === "controls" && (
          <div className="guide-grid">
            <div className="guide-item"><strong>🧠 AI Auto-Assign</strong><span>AI analisis prompt &rarr; assign role tepat &rarr; live log &amp; output</span></div>
            <div className="guide-item"><strong>⚙ Settings</strong><span>Pilih model AI live, model per-role, AI Router, &amp; --add-dir</span></div>
            <div className="guide-item"><strong>☰ Timeline</strong><span>Buka urutan kerja, log eksekusi, output Markdown, &amp; balas agent</span></div>
            <div className="guide-item"><strong>&#9654; Demo</strong><span>Simulasi 5 agent + handoff tiket (0 token)</span></div>
            <div className="guide-item"><strong>&#9672; Oak / Cyber / Matcha</strong><span>Ganti tema interior kantor 1-klik</span></div>
            <div className="guide-item"><strong>&#9728; Siang / &#9790; Malam</strong><span>Ganti cuaca jendela (awan vs bintang &amp; hujan)</span></div>
            <div className="guide-item"><strong>&#9834; Music</strong><span>Lo-Fi Synth adaptif, rintik hujan, SFX, &amp; MP3 lokal</span></div>
            <div className="guide-item"><strong>Scroll / Drag / Follow</strong><span>Zoom in/out, geser kantor, &amp; ikuti karakter berjalan</span></div>
            <div className="guide-item"><strong>Klik Kucing Mochi</strong><span>Elus kucing kantor untuk memunculkan hati &hearts;</span></div>
            <div className="guide-item"><strong>+ Hire &amp; Edit SOP</strong><span>Rekrut role custom baru &amp; latih SOP (SKILL.md)</span></div>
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
