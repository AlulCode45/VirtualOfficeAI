import { findPath, IDLE_SPOTS, pixelToTile, TILE_SIZE, tileToPixel, type GridPoint } from "./pathfinding";
import type { LightingMode } from "./pixelOfficeBg";

export type OfficeTheme = "oak" | "cyber" | "matcha";

export interface ThemePalette {
  name: string;
  floorA: string;
  floorB: string;
  floorSeam: string;
  wallBg: string;
  wallTrim: string;
  zones: {
    exec: [string, string, string];
    pm: [string, string, string];
    pantry: [string, string, string];
    eng: [string, string, string];
    qa: [string, string, string];
  };
}

export function getThemePalette(theme: OfficeTheme, isNight: boolean): ThemePalette {
  if (theme === "cyber") {
    return {
      name: "Cyber",
      floorA: isNight ? "#161B2E" : "#222940",
      floorB: isNight ? "#121728" : "#1D2338",
      floorSeam: "#0B0F1A",
      wallBg: isNight ? "#111626" : "#1E263D",
      wallTrim: "#38BDF8",
      zones: {
        exec: ["#1E1B3A", "#6366F1", "#A5B4FC"],
        pm: ["#122D36", "#06B6D4", "#67E8F9"],
        pantry: ["#2D1B36", "#D946EF", "#F0ABFC"],
        eng: ["#13263B", "#3B82F6", "#93C5FD"],
        qa: ["#2B173B", "#A855F7", "#D8B4FE"]
      }
    };
  }
  if (theme === "matcha") {
    return {
      name: "Matcha",
      floorA: isNight ? "#2B322C" : "#EFE9DC",
      floorB: isNight ? "#252B26" : "#E5DEC9",
      floorSeam: isNight ? "#1D221E" : "#CFC5AE",
      wallBg: isNight ? "#263029" : "#E4EFE7",
      wallTrim: isNight ? "#3F5345" : "#86A789",
      zones: {
        exec: [isNight ? "#26332D" : "#D2E3C8", "#4F6F52", isNight ? "#A7F3D0" : "#2D4A30"],
        pm: [isNight ? "#2A3634" : "#CFE8E0", "#0F766E", isNight ? "#99F6E4" : "#115E59"],
        pantry: [isNight ? "#3A2F29" : "#F6E2D3", "#C2410C", isNight ? "#FDBA74" : "#9A3412"],
        eng: [isNight ? "#26313D" : "#DCE7F3", "#3B82F6", isNight ? "#BFDBFE" : "#1E40AF"],
        qa: [isNight ? "#32293D" : "#EAE2F8", "#7C3AED", isNight ? "#DDD6FE" : "#5B21B6"]
      }
    };
  }
  // Default: Warm Oak Cozy
  return {
    name: "Oak",
    floorA: isNight ? "#3A3128" : "#DFC5A0",
    floorB: isNight ? "#332B23" : "#D6B88E",
    floorSeam: isNight ? "#262019" : "#BE9D72",
    wallBg: isNight ? "#293548" : "#E5E7EB",
    wallTrim: isNight ? "#1E293B" : "#94A3B8",
    zones: {
      exec: [isNight ? "#243042" : "#D6E2EE", isNight ? "#1E293B" : "#9BB3CA", isNight ? "#93C5FD" : "#1E3A5F"],
      pm: [isNight ? "#1D3534" : "#CFE5E1", isNight ? "#134E4A" : "#8BBDB4", isNight ? "#5EEAD4" : "#0F766E"],
      pantry: [isNight ? "#3A2F24" : "#EFE2CD", isNight ? "#57412D" : "#D0B48C", isNight ? "#FCD34D" : "#92400E"],
      eng: [isNight ? "#1E293B" : "#D5E3F3", isNight ? "#334155" : "#94B3D6", isNight ? "#60A5FA" : "#1D4ED8"],
      qa: [isNight ? "#2E2342" : "#E4DCF5", isNight ? "#4C1D95" : "#B5A2DC", isNight ? "#C4B5FD" : "#6D28D9"]
    }
  };
}

export function drawLivingAtmosphere(
  ctx: CanvasRenderingContext2D,
  mode: LightingMode,
  timeMs: number,
  reducedMotion: boolean
) {
  const isNight = mode === "night";
  const t = reducedMotion ? 0 : timeMs / 1000;

  // 1. Animated clouds (day) or twinkling stars & falling rain (night) inside the 3 top windows
  for (const wx of [76, 440, 820]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(wx + 4, 20, 168, 48);
    ctx.clip();

    if (isNight) {
      // Twinkling stars
      const alpha = 0.5 + 0.5 * Math.sin(t * 3 + wx);
      ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
      ctx.fillRect(wx + 24, 28, 3, 3);
      ctx.fillRect(wx + 118, 34, 3, 3);
      // Rain streaks falling across window glass
      ctx.strokeStyle = "rgba(147, 197, 253, 0.55)";
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 12; i++) {
        const rx = wx + 8 + ((i * 19 + t * 28) % 166);
        const ry = 20 + ((i * 17 + t * 95) % 52);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 10);
        ctx.stroke();
      }
    } else {
      // Drifting pixel clouds
      const drift1 = ((t * 9 + wx * 0.2) % 190) - 34;
      const drift2 = ((t * 6 + wx * 0.5 + 90) % 190) - 34;
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.fillRect(Math.round(wx + drift1), 27, 34, 9);
      ctx.fillRect(Math.round(wx + drift1 + 6), 23, 20, 6);
      ctx.fillRect(Math.round(wx + drift2), 36, 26, 7);
    }
    ctx.restore();

    // Sunbeam dust motes on floor in daytime
    if (!isNight && !reducedMotion) {
      for (let m = 0; m < 4; m++) {
        const mx = wx + 32 + m * 38 + Math.sin(t * 0.9 + m + wx) * 6;
        const my = 112 + ((t * 6 + m * 17) % 56);
        ctx.fillStyle = "rgba(255, 251, 235, 0.55)";
        ctx.fillRect(Math.round(mx), Math.round(my), 3, 3);
      }
    }
  }

  // 2. Coffee steam rising from Pantry Coffee Machine (col 26, row 3)
  if (!reducedMotion) {
    const sx = 26 * TILE_SIZE + 38;
    const sy = 3 * TILE_SIZE - 12;
    for (let i = 0; i < 3; i++) {
      const cycle = (t * 0.9 + i * 0.33) % 1;
      const pxX = sx + Math.sin(t * 3 + i * 2) * 4;
      const pyY = sy - cycle * 22;
      ctx.fillStyle = `rgba(255, 255, 255, ${(1 - cycle) * 0.55})`;
      ctx.fillRect(Math.round(pxX), Math.round(pyY), 4, 4);
    }
  }
}

export function drawWallClock(ctx: CanvasRenderingContext2D, timeMs: number) {
  const x = 310;
  const y = 24;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const colon = Math.floor(timeMs / 600) % 2 === 0 ? ":" : " ";

  ctx.save();
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(x, y, 76, 30);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, 76, 30);

  ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = "#38BDF8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${hh}${colon}${mm}`, x + 38, y + 16);
  ctx.restore();
}

export function drawLiveWhiteboard(
  ctx: CanvasRenderingContext2D,
  counts: { queued: number; running: number; completed: number }
) {
  const x = 646;
  const y = 18;
  const w = 114;
  const h = 50;

  ctx.save();
  ctx.fillStyle = "#334155";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(x + 4, y + 4, w - 8, h - 10);

  // Column dividers (TODO | RUN | OK)
  ctx.fillStyle = "#CBD5E1";
  ctx.fillRect(x + 38, y + 6, 1, h - 14);
  ctx.fillRect(x + 74, y + 6, 1, h - 14);

  ctx.font = "700 8px ui-monospace, monospace";
  ctx.fillStyle = "#475569";
  ctx.textAlign = "center";
  ctx.fillText("TODO", x + 21, y + 13);
  ctx.fillText("RUN", x + 56, y + 13);
  ctx.fillText("DONE", x + 92, y + 13);

  // Sticky notes per column reflecting real task counts
  const todoNotes = Math.min(3, Math.max(1, counts.queued));
  const runNotes = Math.min(3, counts.running);
  const doneNotes = Math.min(3, counts.completed);

  for (let i = 0; i < todoNotes; i++) {
    ctx.fillStyle = "#93C5FD";
    ctx.fillRect(x + 10, y + 17 + i * 8, 22, 6);
  }
  for (let i = 0; i < runNotes; i++) {
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(x + 45, y + 17 + i * 8, 22, 6);
  }
  for (let i = 0; i < doneNotes; i++) {
    ctx.fillStyle = "#22C55E";
    ctx.fillRect(x + 81, y + 17 + i * 8, 22, 6);
  }
  ctx.restore();
}

export function drawTvPulse(
  ctx: CanvasRenderingContext2D,
  activeAgents: number,
  timeMs: number,
  reducedMotion: boolean
) {
  const x = 1018;
  const y = 20;
  const w = 72;
  const h = 44;

  ctx.save();
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);

  // Waveform line
  const speed = activeAgents > 0 ? 7 : 2;
  const amp = activeAgents > 0 ? 11 : 3;
  const t = reducedMotion ? 0 : timeMs / 1000;
  ctx.strokeStyle = activeAgents > 0 ? "#22C55E" : "#38BDF8";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= 60; i += 4) {
    const pxX = x + 6 + i;
    const pyY = y + 24 + Math.sin(i * 0.25 - t * speed) * amp * Math.sin((i / 60) * Math.PI);
    if (i === 0) ctx.moveTo(pxX, pyY);
    else ctx.lineTo(pxX, pyY);
  }
  ctx.stroke();

  ctx.font = "700 8px ui-monospace, monospace";
  ctx.fillStyle = "#94A3B8";
  ctx.textAlign = "left";
  ctx.fillText(activeAgents > 0 ? `LIVE ${activeAgents}` : "IDLE", x + 6, y + 12);
  ctx.restore();
}

// --- Office Cat ("Mochi") ---
export interface OfficeCatState {
  x: number;
  y: number;
  facingLeft: boolean;
  sleeping: boolean;
  path: GridPoint[];
  nextRoamAt: number;
  petHeartsUntil: number;
}

export function createInitialCat(): OfficeCatState {
  const start = tileToPixel({ col: 25, row: 7 });
  return {
    x: start.x,
    y: start.y,
    facingLeft: false,
    sleeping: true,
    path: [],
    nextRoamAt: performance.now() + 5000,
    petHeartsUntil: 0
  };
}

export function updateAndDrawOfficeCat(
  ctx: CanvasRenderingContext2D,
  cat: OfficeCatState,
  dt: number,
  now: number,
  reducedMotion: boolean
) {
  if (!reducedMotion) {
    if (cat.path.length === 0 && now >= cat.nextRoamAt) {
      if (Math.random() < 0.45) {
        cat.sleeping = !cat.sleeping;
        cat.nextRoamAt = now + 6500 + Math.random() * 5000;
      } else {
        cat.sleeping = false;
        const spot = IDLE_SPOTS[Math.floor(Math.random() * IDLE_SPOTS.length)];
        cat.path = findPath(pixelToTile(cat.x, cat.y), spot);
        cat.nextRoamAt = now + 8000 + Math.random() * 6000;
      }
    }

    if (cat.path.length > 0) {
      const target = tileToPixel(cat.path[0]);
      const dx = target.x - cat.x;
      const dy = target.y - cat.y;
      const dist = Math.hypot(dx, dy);
      const step = 62 * dt;
      if (Math.abs(dx) > 1) cat.facingLeft = dx < 0;
      if (dist <= step) {
        cat.x = target.x;
        cat.y = target.y;
        cat.path.shift();
      } else {
        cat.x += (dx / dist) * step;
        cat.y += (dy / dist) * step;
      }
    }
  }

  ctx.save();
  ctx.translate(Math.round(cat.x), Math.round(cat.y));

  // Contact shadow
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.fillRect(-10, -2, 20, 5);

  const flip = cat.facingLeft ? -1 : 1;
  ctx.scale(flip, 1);

  if (cat.sleeping && cat.path.length === 0) {
    // Curled sleeping ginger cat
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(-11, -11, 22, 11);
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(-9, -9, 18, 7);
    ctx.fillStyle = "#FEF3C7";
    ctx.fillRect(-2, -6, 7, 4);
    ctx.scale(flip, 1);
    if (!reducedMotion) {
      const bob = Math.sin(now / 500) * 3;
      ctx.font = "700 9px ui-monospace, monospace";
      ctx.fillStyle = "#94A3B8";
      ctx.fillText("zZz", 8, -14 + bob);
    }
  } else {
    // Walking / sitting pixel cat
    const hop = cat.path.length > 0 && !reducedMotion ? Math.abs(Math.sin(now / 120)) * -2 : 0;
    ctx.translate(0, Math.round(hop));
    // Tail
    ctx.fillStyle = "#D97706";
    ctx.fillRect(-12, -14, 4, 8);
    // Body
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(-9, -12, 18, 11);
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(-7, -10, 14, 7);
    // Head & ears
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(2, -18, 10, 9);
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(3, -17, 8, 7);
    ctx.fillRect(3, -20, 3, 3);
    ctx.fillRect(8, -20, 3, 3);
    // Eyes
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(6, -15, 2, 2);
    ctx.fillRect(9, -15, 2, 2);
  }

  ctx.restore();

  // Floating pink hearts when petted!
  if (now < cat.petHeartsUntil) {
    const prog = 1 - (cat.petHeartsUntil - now) / 1400;
    ctx.save();
    ctx.font = "700 13px ui-sans-serif, sans-serif";
    ctx.fillStyle = `rgba(244, 63, 94, ${Math.max(0, 1 - prog)})`;
    ctx.textAlign = "center";
    ctx.fillText("♥", cat.x - 6, cat.y - 24 - prog * 24);
    ctx.fillText("♥", cat.x + 8, cat.y - 30 - prog * 20);
    ctx.restore();
  }
}
