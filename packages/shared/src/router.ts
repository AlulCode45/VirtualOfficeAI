import type { EffortLevel, MissionStep, RoleProfile } from "./types.js";

export interface RoutingDecision {
  intent: "analysis" | "frontend" | "backend" | "qa" | "strategy" | "fullstack";
  routingReason: string;
  detectedPaths: string[];
  steps: MissionStep[];
}

/**
 * Generates a concise, human-readable title (3-7 words) from a raw user prompt
 * so PM can group related tasks & logs under a clear topic name.
 */
export function generateTaskGroupTitle(prompt: string): string {
  const cleaned = prompt
    .replace(/\[role:[a-z0-9_-]+\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Tugas Baru";
  const firstLine = cleaned.split(/\r?\n/)[0].trim();
  const words = firstLine
    .replace(/^(tolong|coba|bantu|please|can you|mohon)\s+/i, "")
    .split(" ")
    .filter(Boolean);
  const short = words.slice(0, 7).join(" ");
  const capped = short.length > 56 ? `${short.slice(0, 53)}...` : short;
  return capped.charAt(0).toUpperCase() + capped.slice(1);
}

/**
 * Extracts directory-like paths mentioned in a prompt (e.g. /Project/kuratorku or ~/Project/app).
 */
export function extractMentionedPaths(prompt: string): string[] {
  const matches = prompt.match(/(?:~|\/[A-Za-z0-9._-]+)(?:\/[A-Za-z0-9._-]+)+/g) ?? [];
  return Array.from(new Set(matches));
}

/**
 * Zero-token deterministic prompt router:
 * User Prompt -> Analyzes intent & assigns the exact right role(s) instead of blindly spawning all 4 roles.
 */
export function analyzeAndRoutePrompt(
  prompt: string,
  roles: RoleProfile[],
  effort: EffortLevel = "low"
): RoutingDecision {
  const lower = prompt.toLowerCase();
  const available = new Set(roles.map((r) => r.roleId));
  const pick = (preferred: string) => (available.has(preferred) ? preferred : roles[0]?.roleId ?? "pm");
  const detectedPaths = extractMentionedPaths(prompt);

  const isAnalysis =
    /\b(analis|analisis|analisa|review|audit|jelaskan|explain|ringkas|summarize|cek struktur|inspect|pelajari|baca project|baca proyek)\b/i.test(
      lower
    );
  const isFullstack =
    /\b(fullstack|end-to-end|bangun aplikasi|buat aplikasi|buatkan aplikasi|seluruh fitur|frontend dan backend|fe dan be)\b/i.test(
      lower
    );
  const isQa = /\b(test|testing|unit test|e2e|qa|bug|debug|error|gagal|fix test|verifikasi)\b/i.test(lower);
  const isFrontend =
    /\b(frontend|front-end|ui|ux|css|tailwind|react|canvas|halaman|tombol|tampilan|layout|komponen)\b/i.test(lower);
  const isBackend =
    /\b(backend|back-end|api|endpoint|server|database|sql|schema|websocket|auth|bridge|node)\b/i.test(lower);
  const isStrategy =
    /\b(prd|roadmap|prioritas|bisnis|strategi|keputusan|go\/no-go|scope|mvp|plan|rencana)\b/i.test(lower);

  // 1. Pure analysis / review / inspection -> 1 focused role (never force FE/BE/QA to edit code!)
  if (isAnalysis && !isFullstack) {
    const roleId = pick(isQa ? "qa" : isBackend && !isFrontend ? "backend" : isFrontend && !isBackend ? "frontend" : "pm");
    const reason = `Intent terdeteksi: Analisis/Review -> ditugaskan ke ${roleId.toUpperCase()} untuk memeriksa dan menyajikan laporan jelas tanpa mengubah kode.`;
    return {
      intent: "analysis",
      routingReason: reason,
      detectedPaths,
      steps: [
        {
          roleId,
          title: "Analisis & Laporan Terstruktur",
          prompt: `${prompt}\n\nBerikan hasil analisis dalam format Markdown yang jelas: (1) Ringkasan Proyek, (2) Struktur & Tech Stack, (3) Temuan Utama / Risiko, dan (4) Rekomendasi Langkah Berikutnya.`,
          effort,
          routingReason: reason
        }
      ]
    };
  }

  // 2. Fullstack / Build entire app -> Sequential pipeline PM -> Backend -> Frontend -> QA
  if (isFullstack || (isFrontend && isBackend)) {
    const reason =
      "Intent terdeteksi: Implementasi lintas Frontend & Backend -> dijalankan urut (PM → Backend → Frontend → QA).";
    return {
      intent: "fullstack",
      routingReason: reason,
      detectedPaths,
      steps: [
        {
          roleId: pick("pm"),
          title: "1. Perencanaan & Kontrak",
          prompt: `Susun rencana singkat & kontrak API (maks 5 poin) untuk:\n${prompt}`,
          effort: "low",
          routingReason: reason
        },
        {
          roleId: pick("backend"),
          title: "2. Implementasi Backend",
          prompt: `Implementasikan sisi backend/API untuk:\n${prompt}`,
          effort,
          routingReason: reason
        },
        {
          roleId: pick("frontend"),
          title: "3. Implementasi Frontend",
          prompt: `Implementasikan sisi frontend/UI untuk:\n${prompt}`,
          effort,
          routingReason: reason
        },
        {
          roleId: pick("qa"),
          title: "4. Verifikasi & QA",
          prompt: `Verifikasi hasil implementasi, jalankan test/build, dan laporkan status PASS/FAIL untuk:\n${prompt}`,
          effort: "low",
          routingReason: reason
        }
      ]
    };
  }

  // 3. Single-domain routing
  if (isQa) {
    const roleId = pick("qa");
    const reason = `Intent terdeteksi: QA / Testing / Bug -> ditugaskan ke ${roleId.toUpperCase()}.`;
    return {
      intent: "qa",
      routingReason: reason,
      detectedPaths,
      steps: [{ roleId, title: "QA & Verifikasi", prompt, effort, routingReason: reason }]
    };
  }

  if (isFrontend) {
    const roleId = pick("frontend");
    const reason = `Intent terdeteksi: Frontend / UI -> ditugaskan ke ${roleId.toUpperCase()}.`;
    return {
      intent: "frontend",
      routingReason: reason,
      detectedPaths,
      steps: [{ roleId, title: "Frontend & UI", prompt, effort, routingReason: reason }]
    };
  }

  if (isBackend) {
    const roleId = pick("backend");
    const reason = `Intent terdeteksi: Backend / API -> ditugaskan ke ${roleId.toUpperCase()}.`;
    return {
      intent: "backend",
      routingReason: reason,
      detectedPaths,
      steps: [{ roleId, title: "Backend & API", prompt, effort, routingReason: reason }]
    };
  }

  if (isStrategy) {
    const roleId = pick("owner");
    const reason = `Intent terdeteksi: Strategi / Produk -> ditugaskan ke ${roleId.toUpperCase()}.`;
    return {
      intent: "strategy",
      routingReason: reason,
      detectedPaths,
      steps: [{ roleId, title: "Strategi & Keputusan", prompt, effort, routingReason: reason }]
    };
  }

  // Default: PM handles general requests cleanly
  const roleId = pick("pm");
  const reason = `Intent umum -> ditugaskan ke ${roleId.toUpperCase()} untuk menganalisis dan menjawab langsung.`;
  return {
    intent: "analysis",
    routingReason: reason,
    detectedPaths,
    steps: [{ roleId, title: "Eksekusi Tugas", prompt, effort, routingReason: reason }]
  };
}

export interface DetectedQuestion {
  isQuestion: boolean;
  question: string | null;
  quickReplies: string[];
}

/**
 * Inspects an agent's final output text to detect whether the agent is asking the user
 * a clarifying question or waiting for confirmation before proceeding.
 */
export function detectAgentQuestion(outputLog: string): DetectedQuestion {
  const clean = (outputLog || "").replace(/```[\s\S]*?```/g, "").trim();
  if (!clean) return { isQuestion: false, question: null, quickReplies: [] };

  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const tailLines = lines.slice(-6);
  const tailText = tailLines.join("\n");

  const questionLine = [...tailLines].reverse().find((l) => l.endsWith("?"));
  const explicitAsk =
    /\b(apakah kamu ingin|apakah anda ingin|apakah mau|mau lanjut|lanjutkan\?|setuju\?|silakan pilih|pilih salah satu|mohon konfirmasi|konfirmasi|butuh jawaban|berikan jawaban|would you like|do you want|please confirm|which option|let me know if you want|shall i proceed|should i)\b/i.test(
      tailText
    );

  if (!questionLine && !explicitAsk) {
    return { isQuestion: false, question: null, quickReplies: [] };
  }

  const question = questionLine || tailLines[tailLines.length - 1] || null;
  const quickReplies: string[] = [];

  // Detect numbered/lettered options in the last 10 lines
  const optionLines = lines.slice(-10).filter((l) => /^(?:[1-4]\.|[A-D]\)|-\s*\*\*Opsi)/i.test(l));
  if (optionLines.length >= 2 && optionLines.length <= 4) {
    optionLines.forEach((l, idx) => {
      const short = l.replace(/^[1-4A-D][.)]\s*/i, "").replace(/\*\*/g, "").slice(0, 42);
      quickReplies.push(`Pilih ${idx + 1}: ${short}`);
    });
  } else if (/\b(lanjut|proceed|setuju|confirm|konfirmasi|implementasi|implement)\b/i.test(tailText)) {
    quickReplies.push("Ya, lanjutkan");
    quickReplies.push("Tunggu, saya ada revisi");
  }

  return { isQuestion: true, question, quickReplies };
}
