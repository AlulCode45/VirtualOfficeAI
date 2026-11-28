# Panduan Penggunaan — Virtual Office AI

Panduan langkah demi langkah untuk menjalankan, mengontrol, melatih agent, dan memasang **Virtual Office AI** di proyek lokalmu.

---

## 1. Alur Penggunaan Cepat

```mermaid
flowchart LR
    A["1. Jalankan<br/>npm run office"] --> B["2. Buka Browser<br/>http://127.0.0.1:5173/"]
    B --> C{"Cara Pakai"}
    C -- "Observer (0 Token)" --> D["Jalankan agy / Claude di Terminal<br/>Kantor otomatis bergerak realtime"]
    C -- "Orchestrator (Web UI)" --> E["Klik Karakter / Mission<br/>Kirim tugas & baca output rapi"]
    E --> F["Klik Rak Server<br/>Pantau PID, Token & Session Replay"]
```

---

## 2. Instalasi & Menjalankan Pertama Kali

### Prasyarat
- **Node.js** `v20+`
- **Antigravity CLI (`agy`)** sudah terpasang dan bisa dipanggil dari terminal (`agy --version`)

### Langkah Menjalankan (1 Perintah)
```bash
npm install
npm run office
```

Semua layanan akan menyala sekaligus:
- **Virtual Office 2D HQ (Utama)**: `http://127.0.0.1:5173/`
- **Live Task Monitor (Tab Terpisah)**: `http://127.0.0.1:4174/`
- **Bridge & Orchestrator API**: `http://127.0.0.1:4173`

> Tekan **`Ctrl + C`** sekali di terminal untuk mematikan seluruh server secara bersih.

---

## 3. Panduan Kontrol Layar Fullscreen (Floating HUD)

Kantor berjalan 100% fullscreen tanpa navbar/sidebar statis. Seluruh kontrol berupa tombol melayang:

| Posisi | Elemen / Tombol | Fungsi |
|---|---|---|
| **Kiri Atas** | `● VIRTUAL OFFICE HQ · N Active` | Status koneksi WebSocket live & jumlah agent yang sedang bekerja |
| **Kanan Atas** | `▶ Demo` | Menjalankan simulasi 5 agent (jalan, handoff tiket, coding, konfeti) dengan **0 token** |
| **Kanan Atas** | `★ Mission` | Membuka **Team Mission Pipeline** (1 tujuan -> rencana PM 0 token -> Approve -> kirim ke tim) |
| **Kanan Atas** | `◈ Oak / Cyber / Matcha` | Mengganti tema warna interior kantor 1-klik |
| **Kanan Atas** | `☀ Siang / ☾ Malam` | Mengganti suasana siang (awan & sinar matahari) <-> malam (bintang, hujan di jendela, & *monitor glow*) |
| **Kanan Atas** | `♪ Music` | Membuka kontrol **Backsound Lo-Fi** (mute by default), slider volume, toggle **Micro SFX**, & pilihan MP3 lokal |
| **Kanan Atas** | `☰ Server` | Membuka **Server Rack Console** (Live Tasks & Session Replay) |
| **Kanan Atas** | `⚡ Feed` | Membuka popover *Live Activity Feed* realtime |
| **Kanan Atas** | `⏸` | Toggle *Reduced Motion* (mengurangi animasi gerakan) |
| **Bawah Tengah** | **Party Dock (`OW`, `PM`, `FE`, `BE`, `QA`, `+ Hire`)** | Klik avatar untuk membuka kartu perintah role; klik **`+ Hire`** untuk merekrut role baru |
| **Dalam Kantor** | **Klik Karakter** | Membuka kartu perintah & *Train SOP* karakter tersebut |
| **Dalam Kantor** | **Klik Rak Server** (pojok kanan bawah) | Membuka konsol proses live, token usage, & *Session Replay* |
| **Dalam Kantor** | **Klik Kucing Mochi** | Mengelus kucing kantor (`♥`) |
| **Kamera** | **Scroll / Drag / `FOLLOW CAM` / `Reset Cam`** | Zoom in/out, geser ruangan, ikuti karakter berjalan, atau reset kamera |
| **Keyboard** | **`Esc`** | Menutup seluruh kartu/modal yang sedang terbuka |

---

## 4. Cara Mengirim Tugas & Membaca Output

1. Klik karakter di kantor (atau avatar-nya di **Dock bawah**).
2. Pada tab **`TUGAS & LIVE OUTPUT`**:
   - Tulis instruksi tugas pada kotak prompt.
   - Pilih tingkat **Effort**:
     - `Low (Hemat Token)` — disarankan untuk PM, QA, triage, dan pertanyaan cepat.
     - `Medium` / `High` — untuk implementasi kode kompleks di Frontend/Backend.
   - Klik **`Kirim Tugas`**.
3. Begitu agent mulai bekerja:
   - Karakter berjalan kembali ke mejanya, monitor menyala, dan LED **Rak Server** berkedip cepat.
   - Hasil jawaban langsung tampil rapi (format Markdown, checklist, & badge kode) di bagian bawah kartu maupun di **Rak Server**.
   - Klik **`Copy`** untuk menyalin atau **`Perbesar ↗`** untuk membuka jendela baca lebar (*Full Reader*).

---

## 5. Cara Melatih SOP & Merekrut Role Baru

### Mengedit SOP Role yang Ada (`Train SOP`)
1. Klik karakter (mis. **QA Engineer**).
2. Pindah ke tab **`TRAIN SOP (SKILL.MD)`**.
3. Edit aturan kerja / format output (disarankan ringkas `<= 500 token` agar tetap hemat token) dan pilih *default effort*.
4. Klik **`Simpan SOP`** — perubahan langsung tersimpan ke `.agents/skills/vo-role-<id>/SKILL.md` dan berlaku pada tugas berikutnya.

### Merekrut Role Baru (`+ Hire`)
1. Klik **`+ Hire`** di ujung kanan Dock bawah.
2. Isi **Role ID** (slug huruf kecil, mis. `devops` atau `designer`), **Nama**, **Jobdesk**, **Warna Baju**, **Effort**, dan SOP awal (opsional).
3. Klik **`Rekrut Agent`** — avatar baru langsung muncul di kantor & Dock!

---

## 6. Cara Memakai Team Mission Pipeline (`★ Mission`)

1. Klik orb **`★ Mission`** di pojok kanan atas.
2. Ketik 1 tujuan besar (mis. *"Tambahkan fitur export CSV riwayat task dan tombol download-nya"*).
3. Klik **`Buat Rencana Tim (0 Token)`** — sistem membuat draft pembagian tugas untuk `PM`, `Backend`, `Frontend`, dan `QA` tanpa menghabiskan token.
4. **Review dulu**: hapus centang role yang tidak perlu, edit prompt-nya, atau sesuaikan *effort*.
5. Klik **`Approve & Dispatch Tim`** — PM akan memicu handoff tiket ke tim dan konsol **Rak Server** terbuka otomatis untuk memantau seluruh progres.

---

## 7. Memutar Ulang Riwayat (`Session Replay`)

1. Klik **Rak Server** di pojok kanan bawah kantor (atau orb **`☰ Server`**).
2. Pindah ke tab **`SESSION REPLAY`**.
3. Pilih tanggal rekaman (`.vo-data/events-YYYY-MM-DD.ndjson`) dan kecepatan (`1x`, `2x`, atau `4x`).
4. Geser **Timeline Scrubber** untuk mengecek detail tiap langkah, atau klik **`▶ Putar di Kantor`** untuk menyaksikan karakter memeragakan ulang riwayat kerja tersebut (0 token).

---

## 8. Memasang Virtual Office AI di Proyek Lain

Kamu bisa memakai Virtual Office AI untuk memantau pekerjaan `agy` (atau Claude Code) di folder proyekmu yang lain:

```bash
# Untuk Antigravity CLI (agy) saja:
npm run vo:install -- /path/ke/proyek-lain

# Untuk Antigravity CLI + Claude Code sekaligus:
npm run vo:install -- /path/ke/proyek-lain --cli all
```

Setelah terpasang:
1. Jalankan `npm run office` di folder `VirtualOfficeAI` (atau arahkan workspace langsung: `node scripts/start-office.mjs --workspace /path/ke/proyek-lain`).
2. Jalankan `agy` seperti biasa di terminal proyek target — seluruh aktivitas otomatis tampil di kantor 2D dengan **0 token tambahan**.

---

## 9. Menambah Musik MP3 Lokal

1. Buat folder `assets/audio/` di dalam `VirtualOfficeAI` (jika belum ada).
2. Taruh file `.mp3`, `.ogg`, atau `.wav` favoritmu di sana (otomatis di-`.gitignore` sehingga tidak ikut ter-push ke Git).
3. Refresh browser -> klik orb **`♪ Music`** -> pilih lagumu di dropdown **Sumber Musik**.

---

## 10. Troubleshooting Singkat

| Gejala | Penyebab & Solusi |
|---|---|
| **Status `Reconnecting...` di kiri atas** | Bridge Server (`4173`) belum menyala. Jalankan `npm run office` di terminal. |
| **Musik tidak berbunyi saat halaman dibuka** | Memang *mute by default* sesuai kebijakan browser. Klik orb **`♪ Music`** -> **`Play Lo-Fi Backsound`**. |
| **Port `4173` / `4174` / `5173` sudah dipakai** | Hentikan proses lama (`Ctrl+C`) atau ubah port via env: `VO_PORT=4273 VO_MONITOR_PORT=4274 npm run office`. |
| **Error `agy` tidak ditemukan saat kirim tugas** | Pastikan `agy` ada di `PATH` terminal (`which agy`). |
| **Sesi terminal `agy` belum muncul di kantor** | Pastikan `.agents/hooks.json` ada di workspace proyek target (jalankan `npm run vo:install -- <path>`). |
