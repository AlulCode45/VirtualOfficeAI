import type { AgentState } from "@vo/shared";
import { GRID_COLS, GRID_ROWS, ROLE_STATIONS, SERVER_RACK_BOUNDS, TILE_SIZE } from "./pathfinding";
import { getThemePalette, type OfficeTheme } from "./officeAtmosphere";

export type LightingMode = "day" | "night";

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawWoodFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseA: string,
  baseB: string,
  seam: string
) {

  px(ctx, 0, 96, w, h - 96, baseA);
  for (let row = 3; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;
      const alt = (col + row) % 2 === 0;
      px(ctx, x, y, TILE_SIZE, TILE_SIZE, alt ? baseA : baseB);
      // Horizontal plank lines
      px(ctx, x, y + 15, TILE_SIZE, 2, seam);
      px(ctx, x, y + 31, TILE_SIZE, 1, seam);
      // Vertical plank stagger
      const offset = row % 2 === 0 ? 12 : 24;
      px(ctx, x + offset, y, 2, 16, seam);
      px(ctx, x + ((offset + 16) % 32), y + 16, 2, 16, seam);
    }
  }
}

function drawCarpetZone(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  cols: number,
  rows: number,
  fill: string,
  border: string,
  label: string,
  labelColor: string
) {
  const x = col * TILE_SIZE;
  const y = row * TILE_SIZE;
  const w = cols * TILE_SIZE;
  const h = rows * TILE_SIZE;

  px(ctx, x, y, w, h, border);
  px(ctx, x + 4, y + 4, w - 8, h - 8, fill);
  // Subtle pixel weave dots
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  for (let py = y + 8; py < y + h - 8; py += 12) {
    for (let pxX = x + 8; pxX < x + w - 8; pxX += 12) {
      ctx.fillRect(pxX, py, 2, 2);
    }
  }

  ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = labelColor;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(label, x + 10, y + 8);
}

function drawPixelPlant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // Contact shadow
  px(ctx, x - 12, y - 4, 24, 8, "rgba(15,23,42,0.22)");
  // Terracotta pot
  px(ctx, x - 10, y - 16, 20, 14, "#B45309");
  px(ctx, x - 12, y - 20, 24, 5, "#D97706");
  px(ctx, x - 10, y - 16, 20, 2, "#78350F");
  // Pixel leaves
  px(ctx, x - 6, y - 34, 12, 14, "#15803D");
  px(ctx, x - 14, y - 30, 10, 10, "#16A34A");
  px(ctx, x + 4, y - 30, 10, 10, "#16A34A");
  px(ctx, x - 8, y - 40, 16, 8, "#22C55E");
  px(ctx, x - 4, y - 44, 8, 6, "#4ADE80");
}

function drawWhiteboard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  px(ctx, x, y, w, 46, "#475569");
  px(ctx, x + 4, y + 4, w - 8, 36, "#F8FAFC");
  // Mini kanban / diagram scribbles
  px(ctx, x + 10, y + 10, 18, 10, "#93C5FD");
  px(ctx, x + 32, y + 10, 18, 10, "#FCD34D");
  px(ctx, x + 54, y + 10, 18, 10, "#86EFAC");
  px(ctx, x + 10, y + 25, w - 24, 3, "#94A3B8");
  px(ctx, x + 10, y + 31, w - 42, 3, "#CBD5E1");
  // Marker tray
  px(ctx, x + 12, y + 42, 36, 4, "#1E293B");
  px(ctx, x + 16, y + 40, 8, 3, "#EF4444");
  px(ctx, x + 28, y + 40, 8, 3, "#2563EB");
}

function drawPantryArea(ctx: CanvasRenderingContext2D, isNight: boolean) {
  const cx = 26 * TILE_SIZE;
  const cy = 3 * TILE_SIZE;
  // Counter base
  px(ctx, cx, cy, 7 * TILE_SIZE, 54, "#1E293B");
  px(ctx, cx + 3, cy + 3, 7 * TILE_SIZE - 6, 42, "#475569");
  px(ctx, cx + 3, cy + 3, 7 * TILE_SIZE - 6, 18, isNight ? "#94A3B8" : "#F1F5F9");

  // Coffee machine
  px(ctx, cx + 22, cy - 12, 34, 34, "#1E293B");
  px(ctx, cx + 26, cy - 8, 26, 12, "#334155");
  px(ctx, cx + 30, cy - 4, 5, 5, "#22C55E"); // Green ready LED
  px(ctx, cx + 39, cy - 4, 5, 5, "#F59E0B");
  px(ctx, cx + 31, cy + 8, 14, 10, "#78350F"); // Coffee pot

  // Mugs on counter
  px(ctx, cx + 74, cy + 6, 10, 10, "#0F766E");
  px(ctx, cx + 88, cy + 6, 10, 10, "#EAB308");

  // Fridge on far right
  px(ctx, cx + 166, cy - 26, 48, 78, "#1E293B");
  px(ctx, cx + 170, cy - 22, 40, 70, isNight ? "#64748B" : "#CBD5E1");
  px(ctx, cx + 170, cy + 8, 40, 3, "#475569");
  px(ctx, cx + 174, cy - 12, 4, 14, "#334155");
  px(ctx, cx + 174, cy + 16, 4, 18, "#334155");

  // Pantry round table (col 29..31, row 7..8)
  const tx = 30.5 * TILE_SIZE;
  const ty = 8 * TILE_SIZE;
  ctx.fillStyle = "rgba(15,23,42,0.18)";
  ctx.beginPath();
  ctx.ellipse(tx, ty + 14, 42, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#92400E";
  ctx.beginPath();
  ctx.ellipse(tx, ty + 6, 40, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#D97706";
  ctx.beginPath();
  ctx.ellipse(tx, ty, 40, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function drawMeetingTable(ctx: CanvasRenderingContext2D, isNight: boolean) {
  const x = 14 * TILE_SIZE;
  const y = 10 * TILE_SIZE;
  const w = 7 * TILE_SIZE;
  const h = 2 * TILE_SIZE;

  // Shadow
  px(ctx, x + 6, y + 10, w, h, "rgba(15,23,42,0.20)");
  // Table body
  px(ctx, x, y, w, h, "#1E293B");
  px(ctx, x + 4, y + 4, w - 8, h - 14, isNight ? "#5C4033" : "#B47B48");
  px(ctx, x + 4, y + h - 10, w - 8, 6, "#6B4423");
  // Papers & laptop in center of meeting table
  px(ctx, x + 44, y + 14, 24, 18, "#F8FAFC");
  px(ctx, x + 98, y + 12, 30, 22, "#334155");
  px(ctx, x + 102, y + 16, 22, 12, "#38BDF8");
  px(ctx, x + 158, y + 16, 20, 14, "#FEF08A");
}

function drawPixelDesk(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  wTiles: number,
  hTiles: number,
  isNight: boolean
) {
  const x = col * TILE_SIZE;
  const y = row * TILE_SIZE;
  const w = wTiles * TILE_SIZE;
  const h = hTiles * TILE_SIZE;

  // Shadow
  px(ctx, x + 4, y + 8, w, h - 2, "rgba(15,23,42,0.22)");
  // Desk outline & legs
  px(ctx, x, y, w, h, "#1E293B");
  // Top surface (warm oak)
  px(ctx, x + 3, y + 3, w - 6, h - 18, isNight ? "#6E4F35" : "#C8955E");
  // Front modesty panel
  px(ctx, x + 3, y + h - 15, w - 6, 12, "#334155");
  // Keyboard on desk
  px(ctx, x + w / 2 - 18, y + 26, 36, 10, "#1E293B");
  px(ctx, x + w / 2 - 15, y + 28, 30, 6, "#94A3B8");
  // Coffee mug / notebook detail
  px(ctx, x + w - 26, y + 14, 12, 12, "#F8FAFC");
  px(ctx, x + 12, y + 14, 14, 18, "#F59E0B");
}

export function buildOfficeBackgroundCanvas(
  mode: LightingMode,
  theme: OfficeTheme = "oak"
): HTMLCanvasElement {
  const w = GRID_COLS * TILE_SIZE;
  const h = GRID_ROWS * TILE_SIZE;
  const isNight = mode === "night";
  const pal = getThemePalette(theme, isNight);

  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  // 1. Wood floor
  drawWoodFloor(ctx, w, h, pal.floorA, pal.floorB, pal.floorSeam);

  // 2. Department carpet zones
  drawCarpetZone(ctx, 1, 3, 10, 7, pal.zones.exec[0], pal.zones.exec[1], "EXECUTIVE (OWNER)", pal.zones.exec[2]);
  drawCarpetZone(ctx, 12, 3, 11, 7, pal.zones.pm[0], pal.zones.pm[1], "PM & PLANNING HUB", pal.zones.pm[2]);
  drawCarpetZone(ctx, 24, 3, 10, 7, pal.zones.pantry[0], pal.zones.pantry[1], "PANTRY & COFFEE", pal.zones.pantry[2]);
  drawCarpetZone(
    ctx,
    1,
    12,
    21,
    8,
    pal.zones.eng[0],
    pal.zones.eng[1],
    "ENGINEERING BAY (FRONTEND & BACKEND)",
    pal.zones.eng[2]
  );
  drawCarpetZone(ctx, 23, 12, 11, 8, pal.zones.qa[0], pal.zones.qa[1], "QA & TESTING LAB", pal.zones.qa[2]);

  // 3. Top Wall (2.5D depth with baseboard & windows)
  px(ctx, 0, 0, w, 96, isNight ? "#1E293B" : "#334155");
  px(ctx, 0, 8, w, 74, pal.wallBg);
  px(ctx, 0, 82, w, 14, pal.wallTrim);
  px(ctx, 0, 92, w, 4, "#0F172A");

  // Windows with Day Sky or Night Stars
  for (const wx of [76, 440, 820]) {
    px(ctx, wx, 16, 176, 56, "#1E293B");
    px(ctx, wx + 4, 20, 168, 48, isNight ? "#0F172A" : "#7DD3FC");
    if (isNight) {
      // Pixel stars & moon
      px(ctx, wx + 22, 30, 3, 3, "#FEF08A");
      px(ctx, wx + 68, 26, 2, 2, "#E2E8F0");
      px(ctx, wx + 128, 34, 3, 3, "#FEF08A");
      px(ctx, wx + 148, 26, 10, 10, "#FDE047");
    } else {
      // Clouds & city silhouette
      px(ctx, wx + 24, 28, 32, 10, "#FFFFFF");
      px(ctx, wx + 106, 32, 38, 10, "#FFFFFF");
      px(ctx, wx + 4, 52, 168, 16, "#93C5FD");
    }
    // Mullions
    px(ctx, wx + 86, 20, 4, 48, "#334155");
    px(ctx, wx + 4, 42, 168, 3, "#334155");
    // Daylight sunbeam on floor
    if (!isNight) {
      ctx.fillStyle = "rgba(254, 249, 195, 0.22)";
      ctx.beginPath();
      ctx.moveTo(wx + 4, 96);
      ctx.lineTo(wx + 172, 96);
      ctx.lineTo(wx + 210, 175);
      ctx.lineTo(wx + 36, 175);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Whiteboard in PM Hub
  drawWhiteboard(ctx, 646, 20, 88);

  // Glass partition walls separating top rooms
  for (const pCol of [11, 23]) {
    const x = pCol * TILE_SIZE;
    px(ctx, x + 8, 96, 14, 5 * TILE_SIZE, "rgba(125, 211, 252, 0.35)");
    px(ctx, x + 8, 96, 3, 5 * TILE_SIZE, "#475569");
    px(ctx, x + 19, 96, 3, 5 * TILE_SIZE, "#475569");
    px(ctx, x + 8, 96 + 5 * TILE_SIZE - 6, 14, 6, "#1E293B");
  }

  // Outer room frame walls
  px(ctx, 0, 96, 24, h - 96, "#1E293B");
  px(ctx, w - 24, 96, 24, h - 96, "#1E293B");
  px(ctx, 0, h - 24, w, 24, "#1E293B");

  // 4. Pantry & Center Meeting Table
  drawPantryArea(ctx, isNight);
  drawMeetingTable(ctx, isNight);

  // 5. Potted pixel plants
  drawPixelPlant(ctx, 56, 140);
  drawPixelPlant(ctx, 396, 140);
  drawPixelPlant(ctx, 56, 616);
  drawPixelPlant(ctx, 1064, 616);

  // 6. Chairs behind each desk
  for (const st of Object.values(ROLE_STATIONS)) {
    const cx = st.seatTile.col * TILE_SIZE + 4;
    const cy = st.seatTile.row * TILE_SIZE + 6;
    px(ctx, cx, cy, 24, 22, "#1E293B");
    px(ctx, cx + 3, cy + 3, 18, 14, "#0F766E");
    px(ctx, cx + 6, cy + 17, 12, 4, "#475569");
  }

  return off;
}

export function drawDeskForegroundAndMonitor(
  ctx: CanvasRenderingContext2D,
  roleId: string,
  state: AgentState,
  timeMs: number,
  isNight: boolean
) {
  const st = ROLE_STATIONS[roleId];
  if (!st) return;

  drawPixelDesk(ctx, st.deskTile.col, st.deskTile.row, st.deskTile.w, st.deskTile.h, isNight);

  // Monitor on desk with dynamic live glow!
  const mx = st.monitorPos.x - 16;
  const my = st.monitorPos.y - 18;
  px(ctx, mx - 2, my - 2, 36, 24, "#0F172A");

  let screenColor = "#1E293B";
  let glowColor: string | null = null;
  if (state === "typing") {
    screenColor = "#10B981";
    glowColor = "rgba(16, 185, 129, 0.35)";
  } else if (state === "reading") {
    screenColor = "#38BDF8";
    glowColor = "rgba(56, 189, 248, 0.35)";
  } else if (state === "thinking") {
    screenColor = "#F59E0B";
    glowColor = "rgba(245, 158, 11, 0.28)";
  } else if (state === "waiting_approval") {
    screenColor = Math.floor(timeMs / 350) % 2 === 0 ? "#F59E0B" : "#B45309";
    glowColor = "rgba(251, 191, 36, 0.42)";
  } else if (state === "error") {
    screenColor = Math.floor(timeMs / 220) % 2 === 0 ? "#EF4444" : "#7F1D1D";
    glowColor = "rgba(239, 68, 68, 0.40)";
  } else if (state === "done") {
    screenColor = "#4ADE80";
    glowColor = "rgba(74, 222, 128, 0.30)";
  }

  px(ctx, mx + 1, my + 1, 30, 18, screenColor);
  // Stand
  px(ctx, mx + 12, my + 22, 8, 5, "#475569");

  // Desk Lamp on right side of monitor (warm functional glow at night when working!)
  const lx = mx + 40;
  const ly = my + 6;
  const lampOn = state !== "idle";
  px(ctx, lx + 2, ly + 10, 8, 3, "#334155"); // base
  px(ctx, lx + 5, ly + 3, 2, 7, "#64748B"); // stem
  px(ctx, lx + 1, ly, 10, 4, lampOn ? "#FBBF24" : "#475569"); // shade
  if (lampOn && isNight) {
    ctx.save();
    const lampGrad = ctx.createRadialGradient(lx + 6, ly + 4, 2, lx + 6, ly + 10, 52);
    lampGrad.addColorStop(0, "rgba(253, 224, 71, 0.38)");
    lampGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = lampGrad;
    ctx.beginPath();
    ctx.arc(lx + 6, ly + 10, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Animated code lines on active monitor
  if (state === "typing" || state === "reading") {
    const offset = Math.floor(timeMs / 180) % 3;
    px(ctx, mx + 4, my + 4 + offset * 4, 18, 2, "#FFFFFF");
    px(ctx, mx + 4, my + 12, 12, 2, "rgba(255,255,255,0.75)");
  }

  // Ambient monitor glow (especially vivid in Night mode)
  if (glowColor) {
    ctx.save();
    const grad = ctx.createRadialGradient(mx + 16, my + 10, 4, mx + 16, my + 10, isNight ? 68 : 42);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mx + 16, my + 10, isNight ? 68 : 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawServerRack(
  ctx: CanvasRenderingContext2D,
  opts: {
    runningCount: number;
    activeAgentsCount: number;
    errorCount: number;
    timeMs: number;
    isNight: boolean;
    hovered: boolean;
    selected: boolean;
  }
) {
  const { x, y, w, h } = SERVER_RACK_BOUNDS;
  const { runningCount, activeAgentsCount, errorCount, timeMs, isNight, hovered, selected } = opts;
  const busy = runningCount > 0 || activeAgentsCount > 0;

  ctx.save();

  // Floor mat / hover highlight under server racks
  if (hovered || selected) {
    ctx.fillStyle = selected ? "rgba(20, 184, 166, 0.25)" : "rgba(56, 189, 248, 0.22)";
    ctx.fillRect(x - 6, y - 4, w + 12, h + 10);
    ctx.strokeStyle = selected ? "#14B8A6" : "#38BDF8";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 6, y - 4, w + 12, h + 10);
  }

  // Contact shadow
  px(ctx, x + 2, y + h - 8, w, 12, "rgba(15, 23, 42, 0.30)");

  // Draw 2 side-by-side tall pixel server racks
  const rackW = 42;
  const rackH = h - 4;
  for (let rIdx = 0; rIdx < 2; rIdx++) {
    const rx = x + 3 + rIdx * 48;
    const ry = y;

    // Chassis outer & inner
    px(ctx, rx, ry, rackW, rackH, "#0F172A");
    px(ctx, rx + 3, ry + 3, rackW - 6, rackH - 6, "#1E293B");
    // Top bevel
    px(ctx, rx + 3, ry + 3, rackW - 6, 6, "#334155");

    // 5 Server blade slots per rack
    for (let slot = 0; slot < 5; slot++) {
      const sy = ry + 13 + slot * 13;
      px(ctx, rx + 6, sy, rackW - 12, 10, "#0F172A");
      // Ventilation slits
      px(ctx, rx + 8, sy + 3, 14, 2, "#334155");
      px(ctx, rx + 8, sy + 6, 14, 2, "#334155");

      // Blinking status LEDs
      const phase = Math.floor(timeMs / (busy ? 140 : 650) + slot * 3 + rIdx * 2) % 4;
      let led1 = "#166534";
      let led2 = "#0F766E";
      if (errorCount > 0 && slot === 0) {
        led1 = phase % 2 === 0 ? "#EF4444" : "#7F1D1D";
      } else if (busy) {
        led1 = phase === 0 || phase === 2 ? "#22C55E" : "#15803D";
        led2 = phase === 1 || phase === 3 ? "#38BDF8" : "#0369A1";
      } else {
        led1 = phase === 0 ? "#22C55E" : "#14532D";
        led2 = "#1E293B";
      }
      px(ctx, rx + 26, sy + 3, 4, 4, led1);
      px(ctx, rx + 32, sy + 3, 4, 4, led2);
    }
  }

  // Ambient server glow when busy or at night
  if (busy || errorCount > 0 || isNight) {
    const glowCol =
      errorCount > 0
        ? "rgba(239, 68, 68, 0.30)"
        : busy
          ? "rgba(56, 189, 248, 0.28)"
          : "rgba(34, 197, 94, 0.16)";
    const grad = ctx.createRadialGradient(x + w / 2, y + h / 2, 8, x + w / 2, y + h / 2, isNight ? 78 : 54);
    grad.addColorStop(0, glowCol);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, isNight ? 78 : 54, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top label pill above Server Rack
  const badgeText =
    errorCount > 0
      ? `SERVER (${errorCount} ERR)`
      : runningCount > 0
        ? `SERVER (${runningCount} RUN)`
        : activeAgentsCount > 0
          ? `SERVER (${activeAgentsCount} LIVE)`
          : "SERVER RACK";

  ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  const tw = ctx.measureText(badgeText).width + 12;
  const bx = Math.round(x + w / 2 - tw / 2);
  const by = Math.round(y - 22);
  ctx.fillStyle = errorCount > 0 ? "#991B1B" : busy ? "#0F766E" : "rgba(15, 23, 42, 0.90)";
  ctx.fillRect(bx, by, Math.round(tw), 17);
  ctx.strokeStyle = hovered || selected ? "#38BDF8" : "rgba(148, 163, 184, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx, by, Math.round(tw), 17);
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, x + w / 2, by + 8.5);

  ctx.restore();
}
